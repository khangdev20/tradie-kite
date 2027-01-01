import { TeamDirectory } from './TeamDirectory'

export const metadata = { title: 'Team & Licences' }

export default function TeamPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
      <TeamDirectory />
    </div>
  )
}
