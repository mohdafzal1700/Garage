import { Compass } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/feedback'

export default function NotFoundPage() {
  return (
    <EmptyState
      className="mt-10"
      icon={<Compass />}
      title="This page doesn't exist"
      description="The link may be old or mistyped."
      action={
        <Button asChild>
          <Link to="/today">Go to Today</Link>
        </Button>
      }
    />
  )
}
