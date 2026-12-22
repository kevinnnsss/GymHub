import { Badge } from '@/shared/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'

interface RoleSectionPageProps {
  title: string
  description: string
  milestone: string
  endpoints: string[]
  checklist: string[]
}

export function RoleSectionPage({
  title,
  description,
  milestone,
  endpoints,
  checklist,
}: RoleSectionPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <Badge variant="outline" className="mb-2">
          {milestone}
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>API dự kiến kết nối</CardTitle>
            <CardDescription>Quy ước chỉ dùng GET / POST theo tài liệu GymHub</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {endpoints.map((ep) => (
              <div
                key={ep}
                className="rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs text-foreground"
              >
                {ep}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tiêu chí nghiệm thu màn hình</CardTitle>
            <CardDescription>Checklist để làm từng story theo QUY-TRINH-BMAD</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
              {checklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
