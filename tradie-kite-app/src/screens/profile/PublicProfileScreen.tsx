import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useEffect, useRef, useState } from 'react'
import { TextInput, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { AppText, Button, makeStyles, NavHeader, Screen, SwitchRow, TextField } from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import api, { ApiError } from '../../services/apiService'
import { formatTradeLabel } from '../../utils/readiness'

type Props = NativeStackScreenProps<ProfileStackParamList, 'PublicProfile'>
const weekdays = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}
type Day = keyof typeof weekdays
type Hours = { timezone: string; days: Partial<Record<Day, string>> }
const dayKeys = Object.keys(weekdays) as Day[]

type Settings = {
  specialtyOptions?: string[]
  tradeSpecialties?: string[] | null
  matchTimezone?: string | null
  matchHours?: Hours | null
  publicProfileSlug: string | null
  publicProfileEnabled: boolean
  firstName: string
  lastName: string
  businessName: string | null
  tradeType: string
  bio: string | null
  serviceSuburbs: string[] | null
  hourlyRateCents: number | null
  hourlyRatePublic: boolean
  calloutFeeCents: number | null
  availableNow: boolean
  emergencyCallouts: boolean
  serviceAreaLat: string | null
  serviceAreaLng: string | null
}
const endpoint = '/tradies/profile/public'

function toForm(profile: Settings) {
  return {
    specialties: profile.tradeSpecialties ?? [],
    schedule: !!profile.matchHours,
    confirmed: !!profile.matchHours && profile.matchHours.timezone === profile.matchTimezone,
    days: profile.matchHours?.days ?? ({} as Hours['days']),
    slug: profile.publicProfileSlug ?? '',
    businessName: profile.businessName ?? '',
    bio: profile.bio ?? '',
    suburbs: profile.serviceSuburbs?.join(', ') ?? '',
    hourly: profile.hourlyRateCents == null ? '' : String(profile.hourlyRateCents / 100),
    callout: profile.calloutFeeCents == null ? '' : String(profile.calloutFeeCents / 100),
    hourlyRatePublic: profile.hourlyRatePublic,
    availableNow: profile.availableNow,
    emergencyCallouts: profile.emergencyCallouts,
    latitude: profile.serviceAreaLat ?? '',
    longitude: profile.serviceAreaLng ?? '',
  }
}
function matchChanges(profile: Settings, form: ReturnType<typeof toForm>) {
  const changes: { tradeSpecialties?: string[]; matchHours?: Hours | null } = {}
  if (JSON.stringify(profile.tradeSpecialties ?? []) !== JSON.stringify(form.specialties))
    changes.tradeSpecialties = form.specialties
  if (!form.schedule) {
    if (profile.matchHours) changes.matchHours = null
    return changes
  }
  if (!profile.matchTimezone || !form.confirmed)
    throw new Error('Confirm your personal time zone to use schedule matching.')
  const days: Hours['days'] = {}
  for (const key of dayKeys) {
    const value = form.days[key]?.trim()
    if (!value) continue
    if (!/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(value) || value.slice(0, 5) >= value.slice(6))
      throw new Error('Check ' + weekdays[key] + ' hours. Enter a range such as 08:00-17:00.')
    days[key] = value
  }
  if (!Object.keys(days).length) throw new Error('Enter working hours for at least one day.')
  if (
    profile.matchHours?.timezone !== profile.matchTimezone ||
    dayKeys.some(key => days[key] !== profile.matchHours?.days[key])
  )
    changes.matchHours = { timezone: profile.matchTimezone, days }
  return changes
}

function cents(input: string, label: string) {
  if (!input.trim()) return null
  if (!/^\d+(\.\d{1,2})?$/.test(input.trim())) throw new Error(`Enter a valid ${label} in dollars and cents.`)
  return Math.round(Number(input) * 100)
}

export function PublicProfileScreen({ navigation }: Props) {
  const styles = useStyles()
  const [profile, setProfile] = useState<Settings | null>(null)
  const [form, setForm] = useState<ReturnType<typeof toForm> | null>(null)
  const slugInput = useRef<TextInput>(null)
  const suburbInput = useRef<TextInput>(null)
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    api
      .get<unknown, { data: Settings }>(endpoint, { signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return
        setProfile(response.data)
        setForm(toForm(response.data))
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('Could not load your public profile.')
      })
    return () => controller.abort()
  }, [attempt])

  function update<K extends keyof ReturnType<typeof toForm>>(key: K, value: ReturnType<typeof toForm>[K]) {
    setMessage('')
    setForm(current => current && { ...current, [key]: value })
  }
  async function save(enabled: boolean, unpublish = false) {
    if (!form || !profile || busy) return
    setBusy(true)
    try {
      if (!unpublish && (enabled || form.slug.trim()) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
        slugInput.current?.focus()
        throw new Error('Enter a profile link slug using lowercase letters, numbers and hyphens.')
      }
      if (enabled && !form.suburbs.split(',').some(value => value.trim())) {
        suburbInput.current?.focus()
        throw new Error('Add a service suburb before publishing.')
      }
      const body = unpublish
        ? { enabled: false }
        : {
            enabled,
            ...matchChanges(profile, form),
            slug: form.slug.trim() || undefined,
            businessName: form.businessName,
            bio: form.bio,
            serviceSuburbs: form.suburbs
              .split(',')
              .map(s => s.trim())
              .filter(Boolean),
            hourlyRateCents: cents(form.hourly, 'hourly rate'),
            calloutFeeCents: cents(form.callout, 'call-out fee'),
            hourlyRatePublic: form.hourlyRatePublic,
            availableNow: form.availableNow,
            emergencyCallouts: form.emergencyCallouts,
            serviceAreaLat: form.latitude.trim() ? Number(form.latitude) : null,
            serviceAreaLng: form.longitude.trim() ? Number(form.longitude) : null,
          }
      if ('serviceAreaLat' in body && [body.serviceAreaLat, body.serviceAreaLng].some(n => n != null && !Number.isFinite(n))) {
        throw new Error('Enter valid service-area coordinates.')
      }
      const { data } = await api.patch<unknown, { data: Settings }>(endpoint, body)
      setProfile(data)
      setForm(toForm(data))
      setMessage(
        unpublish
          ? 'Profile removed from Find a Tradie.'
          : enabled
            ? 'Your public profile has been saved.'
            : 'Draft saved.',
      )
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SLUG_TAKEN') slugInput.current?.focus()
      setMessage(error instanceof Error ? error.message : 'Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Public profile" leadingLabel="Back to account" onLeadingPress={navigation.goBack} />}
    >
      {message ? (
        <AppText accessibilityRole="alert" accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
      {!form || !profile ? (
        message ? (
          <Button
            label="Try again"
            onPress={() => {
              setMessage('')
              setAttempt(a => a + 1)
            }}
          />
        ) : (
          <AppText>Loading profile…</AppText>
        )
      ) : (
        <View style={styles.fields} pointerEvents={busy ? 'none' : 'auto'}>
          <SectionIcon name="user">
            <AppText variant="heading" accessibilityRole="header">
              {profile.publicProfileEnabled ? 'Listed on Find a Tradie' : 'Private profile'}
            </AppText>
          </SectionIcon>
          <Group spaced>
            <TextField
              ref={slugInput}
              label="Profile link slug"
              hint="Use lowercase letters, numbers and hyphens."
              autoCapitalize="none"
              maxLength={80}
              value={form.slug}
              onChangeText={v => update('slug', v)}
            />
            <TextField
              label="Business display name"
              maxLength={120}
              value={form.businessName}
              onChangeText={v => update('businessName', v)}
            />
            <TextField
              label="About your work"
              multiline
              maxLength={150}
              value={form.bio}
              onChangeText={v => update('bio', v)}
            />
          </Group>
          <Group spaced>
            <TextField
              ref={suburbInput}
              label="Service suburbs"
              hint="Separate suburbs with commas."
              value={form.suburbs}
              onChangeText={v => update('suburbs', v)}
            />
            <AppText>Optional public map pin. Choose a point in your service area that customers may see.</AppText>
            <TextField label="Service area latitude" value={form.latitude} onChangeText={v => update('latitude', v)} />
            <TextField label="Service area longitude" value={form.longitude} onChangeText={v => update('longitude', v)} />
          </Group>
          <Group spaced>
            <TextField
              label="Hourly rate (AUD)"
              keyboardType="decimal-pad"
              value={form.hourly}
              onChangeText={v => update('hourly', v)}
            />
            <SwitchRow
              title="Show hourly rate publicly"
              value={form.hourlyRatePublic}
              onValueChange={v => update('hourlyRatePublic', v)}
            />
            <TextField
              label="Call-out fee (AUD)"
              hint="Leave blank for quote on request."
              keyboardType="decimal-pad"
              value={form.callout}
              onChangeText={v => update('callout', v)}
            />
            <SwitchRow title="Available now" value={form.availableNow} onValueChange={v => update('availableNow', v)} />
            <SwitchRow
              title="Emergency call-outs"
              value={form.emergencyCallouts}
              onValueChange={v => update('emergencyCallouts', v)}
            />
          </Group>
          {!!profile.specialtyOptions?.length && (
            <View style={styles.section}>
              <AppText variant="navTitle" accessibilityRole="header">
                Public specialties
              </AppText>
              <AppText>Choose the work you offer. Customers can see these specialties on your profile.</AppText>
              {Array.from(new Set([...profile.specialtyOptions, ...form.specialties])).map(option => (
                <SwitchRow
                  key={option}
                  title={option}
                  value={form.specialties.includes(option)}
                  onValueChange={on =>
                    update(
                      'specialties',
                      on ? [...form.specialties, option] : form.specialties.filter(s => s !== option),
                    )
                  }
                />
              ))}
            </View>
          )}
          {(!!profile.matchTimezone || !!profile.matchHours) && (
            <View style={styles.section}>
              <AppText variant="navTitle" accessibilityRole="header">
                Smart Match
              </AppText>
              <SwitchRow
                title="Check my personal schedule"
                subtitle="Customers may see a possible time match for today or tomorrow. Job details and working hours stay private."
                value={form.schedule}
                onValueChange={on => {
                  update('schedule', on)
                  update('confirmed', false)
                }}
              />
              {form.schedule ? (
                <>
                  <AppText>We check your personal jobs only. You still confirm every request.</AppText>
                  {profile.matchTimezone ? (
                    <SwitchRow
                      title={'Confirm time zone · ' + profile.matchTimezone}
                      value={form.confirmed}
                      onValueChange={v => update('confirmed', v)}
                    />
                  ) : (
                    <AppText>Turn off matching until your personal time zone is set.</AppText>
                  )}
                  <AppText>Enter one range per day in 24-hour time. Leave days off blank.</AppText>
                  {dayKeys.map(key => (
                    <TextField
                      key={key}
                      label={weekdays[key] + ' hours'}
                      placeholder="08:00-17:00"
                      autoCorrect={false}
                      maxLength={11}
                      value={form.days[key] ?? ''}
                      onChangeText={v => update('days', { ...form.days, [key]: v })}
                    />
                  ))}
                </>
              ) : (
                <AppText>Saving with this off removes your Smart Match hours.</AppText>
              )}
            </View>
          )}
          <View style={styles.preview}>
            <AppText variant="navTitle" accessibilityRole="header">
              Public preview
            </AppText>
            <AppText>
              {form.businessName.trim() || `${profile.firstName} ${profile.lastName}`} ·{' '}
              {formatTradeLabel(profile.tradeType)}
            </AppText>
            <AppText>{form.suburbs || 'Add a service suburb'}</AppText>
            {form.specialties.length > 0 && <AppText>{form.specialties.join(', ')}</AppText>}
            {form.bio ? <AppText>{form.bio}</AppText> : null}
            <AppText>{form.hourlyRatePublic && form.hourly ? `$${form.hourly}/hr` : 'Quote on request'}</AppText>
            <AppText>{form.callout ? `Call-out $${form.callout}` : 'Call-out on request'}</AppText>
            {form.availableNow && <AppText>Available now</AppText>}
            {form.emergencyCallouts && <AppText>Emergency call-outs</AppText>}
            {form.latitude && form.longitude ? (
              <AppText>
                Public map pin: {form.latitude}, {form.longitude}
              </AppText>
            ) : null}
          </View>
          <Button
            label={profile.publicProfileEnabled ? 'Save public profile' : 'Publish profile'}
            disabled={busy}
            onPress={() => save(true)}
          />
          {profile.publicProfileEnabled ? (
            <Button
              label="Remove from Find a Tradie"
              variant="secondary"
              disabled={busy}
              onPress={() => save(false, true)}
            />
          ) : (
            <Button label="Save private draft" variant="secondary" disabled={busy} onPress={() => save(false)} />
          )}
        </View>
      )}
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.sm },
  fields: { gap: t.space.m },
  section: { gap: t.space.sm, borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card, padding: t.space.sm },
  preview: { gap: t.space.s, backgroundColor: t.colors.fill, borderRadius: t.radius.control, padding: t.space.m },
}))
