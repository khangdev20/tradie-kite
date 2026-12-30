// Older uploads preserved the spelling of the job UUID in the URL. R2 keys
// are case sensitive, so preserve the stored path and compare only that UUID
// case insensitively. Neither the organisation nor the filename is a wildcard.
export function jobPhotoName(key: string, orgId: string, jobId: string) {
  const [folder, org, job, name, extra] = key.split('/')
  if (folder === 'job-photos' && org === orgId && job?.toLowerCase() === jobId.toLowerCase() &&
      extra === undefined && /^[a-f0-9]{64}\.(jpg|png)$/.test(name)) return name
}

export function attachedPhotoKey(keys: string[], orgId: string, jobId: string, name: string) {
  return keys.find(key => jobPhotoName(key, orgId, jobId) === name)
}
