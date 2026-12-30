import { organisations } from '../db/schema/teams'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { user } from '../db/schema/better-auth'
import { tradies, tradieAuthMethods, onboardingEvents } from '../db/schema/tradies'
import { tradeDocuments } from '../db/schema/documents'
import { ABNService } from './abn.service'
import { validateLegalConsent, type LegalConsentInput } from '../domain/legal'

export type OnboardingStatus =
  | 'PHONE_PENDING'
  | 'PHONE_VERIFIED'
  | 'PROFILE_SUBMITTED'
  | 'DOCS_IN_PROGRESS'
  | 'DOCS_SUBMITTED'
  | 'APPROVED_FOR_BETA'
  | 'MANUAL_REVIEW'

export type ResumeStep =
  | 'trade'
  | 'personal'
  | 'verify'
  | 'business'
  | 'review'
  | 'tracking'
  | 'complete'

export interface CompleteProfileInput {
  authUserId: string
  first_name: string
  last_name: string
  email: string
  phone: string
  trade_type: string
  business_name: string
  abn: string
  has_public_liability: boolean
  experience_years?: string
  legal_consent: LegalConsentInput
}

export interface OnboardingStatusResult {
  onboarding_status: OnboardingStatus
  resume_step: ResumeStep
  tradie: {
    first_name: string
    last_name?: string
    trade_type: string
    abn_verified: boolean
    abn_verification_status: string
    business_name?: string
  } | null
  documents: Array<{
    doc_type: string
    status: string
    file_name?: string
    expires_at?: string
    rejection_reason?: string
  }>
  required_documents: string[]
  can_access_app: boolean
  blockers: string[]
}

const REQUIRED_DOCS = ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE']
const REVIEW_STEPS = ['PROFILE_SUBMITTED', 'DOCS_IN_PROGRESS', 'DOCS_SUBMITTED']

// A fresh presign alone is not an upload. A newer completed submission replaces
// the prior decision, even if a previous document had already been approved.
export function currentDocuments(rows: (typeof tradeDocuments.$inferSelect)[], now = Date.now()) {
  return REQUIRED_DOCS.map(docType => {
    const doc = rows.find(row => row.docType === docType && (row.status !== 'PENDING' || row.fileSizeBytes))
    if (!doc) return { doc_type: docType, status: 'MISSING' }
    const expired = doc.expiresAt && doc.expiresAt.getTime() <= now
    // Old OCR workers used to set VERIFIED from text length alone.
    const ocrOnly = doc.ocrPayload && !doc.verifiedAt && !doc.verifiedBy
    return {
      doc_type: doc.docType,
      status: expired ? 'EXPIRED' : ocrOnly && doc.status === 'VERIFIED' ? 'UNDER_REVIEW' : doc.status,
      expires_at: doc.expiresAt?.toISOString(),
      ...(!expired && doc.status === 'REJECTED' && doc.rejectionReason
        ? { rejection_reason: doc.rejectionReason } : {}),
    }
  })
}

export async function initialisePersonalOrg(tx: DbTransaction, tradieId: string, abn: string, registered: boolean) {
  // Only seed GST when the personal organisation first receives an ABN.
  // Never overwrite the registration of an existing business.
  await tx.update(organisations).set({
    abn,
    gstRegistered: sql`case when ${organisations.abn} is null and ${organisations.gstRegistered} is not true
                       then ${registered} else ${organisations.gstRegistered} end`,
  }).where(and(eq(organisations.ownerId, tradieId), eq(organisations.kind, 'personal'),
    sql`(${organisations.abn} is null or ${organisations.abn} = ${abn})`))
}

async function verifiedPhone(authUserId: string, phone: string, exec: DbTransaction | typeof db) {
  const [identity] = await exec.select({ id: user.id }).from(user).where(and(
    eq(user.id, authUserId), eq(user.phoneNumber, phone), eq(user.phoneNumberVerified, true),
  )).limit(1)
  return !!identity
}

const VALID_TRADE_TYPES = [
  'PLUMBER', 'ELECTRICIAN', 'CARPENTER',
  'HVAC', 'PAINTER', 'TILER', 'ROOFER', 'OTHER',
]

export class OnboardingService {
  /**
   * Complete tradie profile after phone OTP verification.
   * Creates the tradie row and validates ABN.
   */
  static async completeProfile(input: CompleteProfileInput) {
    const {
      authUserId,
      first_name,
      last_name,
      email,
      phone,
      trade_type,
      business_name,
      abn,
      has_public_liability,
      experience_years,
      legal_consent,
    } = input

    // 1. Look up the Core row created at sign-up / OTP (PHONE_PENDING | PHONE_VERIFIED).
    //    Register/ensureTradie inserts early, so Activate Profile must UPDATE that row —
    //    not no-op — or the app stays stuck on resume_step=business forever.
    const [existing] = await db
      .select()
      .from(tradies)
      .where(eq(tradies.authUserId, authUserId))
      .limit(1)

    const existingStatus = existing?.onboardingStatus as OnboardingStatus | undefined
    if (existing && existingStatus && !['PHONE_PENDING', 'PHONE_VERIFIED'].includes(existingStatus)) {
      // Idempotent once business details were already submitted.
      return {
        tradie_id: existing.id,
        onboarding_status: existingStatus,
        abn_entity_name: existing.abnEntityName,
        abn_verification_status: existing.abnVerificationStatus,
        next_url: '/tradie-tracking',
        already_existed: true,
      }
    }

    if (!await verifiedPhone(authUserId, phone, db)) {
      throw Object.assign(new Error('Enter the mobile number you verified by SMS.'), {
        code: 'PHONE_NOT_VERIFIED', status: 403,
      })
    }

    // 2. Validate trade_type
    if (!VALID_TRADE_TYPES.includes(trade_type.toUpperCase())) {
      throw Object.assign(new Error(`Invalid trade type: ${trade_type}`), { code: 'INVALID_TRADE_TYPE', status: 400 })
    }

    // 3. Validate ABN Luhn
    if (!ABNService.validateLuhn(abn)) {
      throw Object.assign(new Error('Invalid ABN checksum'), { code: 'ABN_INVALID', status: 400 })
    }

    // 4. Validate legal consent
    const legalError = validateLegalConsent(legal_consent)
    if (legalError) {
      const message = legalError.endsWith('_VERSION_MISMATCH')
        ? 'Update the app or reload the page to review the latest Terms and Privacy Policy.'
        : legalError
      throw Object.assign(new Error(message), { code: legalError, status: 400 })
    }

    // 5. ABN lookup with Redis cache
    let abnEntityName: string | null = null
    let abnGstRegistered = false
    let abnVerifiedAt: Date | null = null
    let abnVerificationStatus = 'UNVERIFIED'

    const abnDetails = await ABNService.lookup(abn)

    if (abnDetails === null) {
      // ABR API is down — allow with PENDING_MANUAL_REVIEW
      abnVerificationStatus = 'PENDING_MANUAL_REVIEW'
    } else if (!abnDetails.active) {
      throw Object.assign(
        new Error('ABN is inactive or cancelled at the Australian Business Register'),
        { code: 'ABN_INACTIVE', status: 400 }
      )
    } else {
      abnEntityName = abnDetails.entityName
      abnGstRegistered = abnDetails.gstRegistered
      abnVerifiedAt = new Date()
      abnVerificationStatus = 'VERIFIED'
    }

    // 6. Insert or advance the existing phone-verified row to PROFILE_SUBMITTED
    const now = new Date()
    const profileValues = {
      firstName: first_name,
      lastName: last_name,
      email: email || null,
      phone: phone || null,
      tradeType: trade_type.toUpperCase() as any,
      businessName: business_name,
      abn: ABNService.clean(abn),
      abnVerifiedAt: abnVerifiedAt ?? undefined,
      abnEntityName: abnEntityName ?? undefined,
      abnGstRegistered,
      abnVerificationStatus,
      hasPublicLiabilityDeclared: has_public_liability,
      experienceYears: experience_years,
      onboardingStatus: 'PROFILE_SUBMITTED' as const,
      isActive: true,
      // Legal consent
      termsAcceptedAt: now,
      termsVersion: legal_consent.terms_version,
      privacyAcceptedAt: now,
      privacyVersion: legal_consent.privacy_version,
      disclaimerAcceptedAt: now,
      disclaimerVersion: legal_consent.disclaimer_version,
    }

    const tradie = await db.transaction(async (tx) => {
      let account = existing
      if (existing) {
        const [updated] = await tx
          .update(tradies)
          .set(profileValues)
          .where(and(eq(tradies.id, existing.id), eq(tradies.isActive, true),
            inArray(tradies.onboardingStatus, ['PHONE_PENDING', 'PHONE_VERIFIED'])))
          .returning()
        if (!updated) throw Object.assign(new Error('Profile changed. Refresh and try again.'), {
          code: 'PROFILE_CHANGED', status: 409,
        })
        account = updated
      } else {
        const [created] = await tx
          .insert(tradies)
          .values({
            authUserId,
            ...profileValues,
            isOnboarded: false,
          })
          .returning()
        account = created
      }

      await tx.update(organisations).set({ name: business_name })
        .where(and(eq(organisations.ownerId, account.id), eq(organisations.kind, 'personal')))
      if (abnVerifiedAt) await initialisePersonalOrg(tx, account.id, profileValues.abn, abnGstRegistered)

      // 7. Record phone auth method
      await tx.insert(tradieAuthMethods).values({
        tradieId: account.id,
        provider: 'phone',
        providerId: authUserId,
        phone,
        isPrimary: true,
      }).onConflictDoNothing()

      // 8. Emit audit event
      await tx.insert(onboardingEvents).values({
        tradieId: account.id,
        step: 'PROFILE_SUBMITTED',
        metadata: JSON.stringify({
          trade_type,
          abn_status: abnVerificationStatus,
          advanced_existing: Boolean(existing),
        }),
      })

      return account
    })

    return {
      tradie_id: tradie.id,
      onboarding_status: 'PROFILE_SUBMITTED' as OnboardingStatus,
      abn_entity_name: abnEntityName,
      abn_verification_status: abnVerificationStatus,
      next_url: '/tradie-tracking',
      already_existed: Boolean(existing),
    }
  }

  // requireAuthUser already looked up this account for the current request.
  static async getStatus(tradie: typeof tradies.$inferSelect | undefined): Promise<OnboardingStatusResult> {
    if (!tradie) {
      return {
        onboarding_status: 'PHONE_VERIFIED',
        resume_step: 'business',
        tradie: null,
        documents: [],
        required_documents: REQUIRED_DOCS,
        can_access_app: false,
        blockers: [],
      }
    }

    // A person may have submitted documents before this activation path shipped.
    // Recheck on login and explicit refresh, not just when a worker finishes.
    if (!tradie.isOnboarded && REVIEW_STEPS.includes(tradie.onboardingStatus)) {
      return db.transaction(tx => this.evaluateSubmission(tradie.id, tx))
    }
    return this.readStatus(tradie, db)
  }

  private static async readStatus(tradie: typeof tradies.$inferSelect, exec: typeof db | DbTransaction) {
    const uploadedDocs = await exec.select().from(tradeDocuments)
      .where(eq(tradeDocuments.tradieId, tradie.id))
      .orderBy(desc(tradeDocuments.createdAt), desc(tradeDocuments.id))
    const documents = currentDocuments(uploadedDocs)
    const blockers: string[] = []
    const status = tradie.onboardingStatus as OnboardingStatus
    if (status === 'MANUAL_REVIEW') blockers.push('MANUAL_REVIEW')
    if (!tradie.isOnboarded && REVIEW_STEPS.includes(status)) {
      if (!tradie.phone || !await verifiedPhone(tradie.authUserId, tradie.phone, exec)) blockers.push('PHONE_NOT_VERIFIED')
      if (!tradie.abn || !tradie.abnVerifiedAt || tradie.abnVerificationStatus !== 'VERIFIED') blockers.push('ABN_MANUAL_REVIEW')
      if (!tradie.termsAcceptedAt || !tradie.privacyAcceptedAt || !tradie.disclaimerAcceptedAt) blockers.push('CONSENT_REQUIRED')
      if (!tradie.isActive) blockers.push('ACCOUNT_INACTIVE')
    }
    for (const doc of documents) {
      if (!['VERIFIED', 'EXPIRING_SOON'].includes(doc.status)) blockers.push(`DOC_${doc.doc_type}_${doc.status}`)
    }
    return {
      onboarding_status: status,
      resume_step: blockers.includes('PHONE_NOT_VERIFIED') ? 'verify' as const : this.deriveResumeStep(status),
      tradie: {
        first_name: tradie.firstName,
        last_name: tradie.lastName,
        trade_type: tradie.tradeType,
        abn_verified: !!tradie.abnVerifiedAt,
        abn_verification_status: tradie.abnVerificationStatus,
        business_name: tradie.businessName ?? undefined,
      },
      documents,
      required_documents: REQUIRED_DOCS,
      can_access_app: tradie.isOnboarded,
      blockers,
    }
  }

  static async evaluateSubmission(tradieId: string, tx: DbTransaction): Promise<OnboardingStatusResult> {
    const [tradie] = await tx.select().from(tradies).where(eq(tradies.id, tradieId)).for('update')
    if (!tradie) throw new Error('Unknown account')
    const result = await this.readStatus(tradie, tx)
    // Renewals and expired credentials have separate booking rules. Never
    // demote a working account or override a manual hold via this path.
    if (tradie.isOnboarded || !REVIEW_STEPS.includes(tradie.onboardingStatus)) return result

    const submitted = result.documents.filter(doc => doc.status !== 'MISSING').length
    const ready = result.blockers.length === 0
    const next = ready ? 'APPROVED_FOR_BETA' : submitted === REQUIRED_DOCS.length
      ? 'DOCS_SUBMITTED' : submitted ? 'DOCS_IN_PROGRESS' : 'PROFILE_SUBMITTED'
    if (next !== tradie.onboardingStatus) {
      await tx.update(tradies).set({ onboardingStatus: next, isOnboarded: ready, updatedAt: new Date() })
        .where(eq(tradies.id, tradieId))
      if (ready) {
        // Earlier versions captured verified ABNs without initialising the personal organisation.
        if (tradie.abn) await initialisePersonalOrg(tx, tradieId, tradie.abn, tradie.abnGstRegistered === true)
        await tx.insert(onboardingEvents).values({ tradieId, step: next })
      }
    }
    return { ...result, onboarding_status: next, can_access_app: ready,
      resume_step: result.resume_step === 'verify' ? 'verify' : this.deriveResumeStep(next) }
  }

  private static deriveResumeStep(status: OnboardingStatus): ResumeStep {
    switch (status) {
      case 'PHONE_PENDING': return 'verify'
      case 'PHONE_VERIFIED': return 'business'
      case 'PROFILE_SUBMITTED': return 'tracking'
      case 'DOCS_IN_PROGRESS': return 'tracking'
      case 'DOCS_SUBMITTED': return 'tracking'
      case 'APPROVED_FOR_BETA': return 'complete'
      case 'MANUAL_REVIEW': return 'tracking'
      default: return 'trade'
    }
  }

  /**
   * Update onboarding status when documents change.
   */
  static async refreshDocumentStatus(tradieId: string) {
    return db.transaction(tx => this.evaluateSubmission(tradieId, tx))
  }
}
