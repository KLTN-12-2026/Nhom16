import { JobsExplorer } from '../jobs/JobsExplorer'
import { PublicPageShell } from './PublicPageShell'

export default function JobsPage() {
  return (
    <PublicPageShell>
      <JobsExplorer />
    </PublicPageShell>
  )
}
