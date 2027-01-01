'use client'

import { useId, useRef, useState } from 'react'
import { Input } from './ui/input'
import { Label } from './ui/label'

type Photo = { type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
type Selection = { photos?: Photo[]; blocked: boolean }

export function useEnquiryPhotos() {
  const [selection, setSelection] = useState<Selection>({ blocked: false })
  return { ...selection, field: <PhotoField onChange={setSelection} /> }
}

function PhotoField({ onChange }: { onChange: (selection: Selection) => void }) {
  const id = useId()
  const sequence = useRef(0)
  const [error, setError] = useState('')
  const [names, setNames] = useState<string[]>([])
  async function select(files: File[]) {
    const batch = ++sequence.current
    setNames([])
    setError('')
    onChange({ blocked: true })
    try {
      if (files.length > 4) throw new Error('Choose up to four photos.')
      const photos: Photo[] = []
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024 || !file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Select JPEG, PNG or WebP files up to 5 MB each.')
        }
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onerror = () => reject(new Error('Could not read the photo. Choose another file.'))
          reader.onload = () => resolve(String(reader.result).split(',')[1])
          reader.readAsDataURL(file)
        })
        if (batch !== sequence.current) return
        photos.push({ data, type: file.type as Photo['type'] })
      }
      setNames(files.map(file => file.name))
      onChange({ photos: photos.length ? photos : undefined, blocked: false })
    } catch (err) {
      if (batch === sequence.current) setError((err as Error).message)
    }
  }
  return <div className="space-y-2">
    <Label htmlFor={id}>Photos (optional)</Label>
    <p id={id + '-hint'} className="text-sm text-muted-foreground">Up to 4 JPEG, PNG or WebP files, 5 MB each. Leave out private documents.</p>
    <Input id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby={id + '-hint'}
      aria-invalid={!!error} className="h-11 py-2" onChange={event => { void select(Array.from(event.target.files ?? [])) }} />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!!names.length && <p role="status" className="break-all text-sm">{names.join(', ')}</p>}
    {(error || !!names.length) && <button type="button" className="min-h-11 text-sm underline" onClick={() => {
      (document.getElementById(id) as HTMLInputElement).value = ''
      void select([])
    }}>Remove all photos</button>}
  </div>
}
