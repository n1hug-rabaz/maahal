import { redirect } from 'next/navigation'

/** עומס החונכים מוצג עכשיו במסך 'אנשים' — אותו נתון, מסך אחד. */
export default function MentorsRedirectPage() {
  redirect('/reports/soldiers')
}
