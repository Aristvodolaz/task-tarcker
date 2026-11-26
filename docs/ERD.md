# Entity-relationship diagram (current schema)

Source of truth: `apps/api/prisma/schema.prisma`.

```mermaid
erDiagram
  Tenant ||--o{ Membership : has
  User ||--o{ Membership : has
  Tenant ||--o{ Project : owns
  Project ||--o{ Issue : contains
  Tenant ||--o{ Issue : owns
  User ||--o{ Issue : "created by (creatorId)"
  User o|--o{ Issue : "assigned to (assigneeId)"

  Tenant {
    uuid id PK
    string name
    string slug UK
  }
  User {
    uuid id PK
    string email UK
    string name
    string passwordHash
  }
  Membership {
    uuid id PK
    uuid tenantId FK
    uuid userId FK
    enum role "OWNER | ADMIN | MEMBER"
  }
  Project {
    uuid id PK
    uuid tenantId FK
    string key "UK with tenantId"
    string name
    int nextNumber
  }
  Issue {
    uuid id PK
    uuid tenantId FK
    uuid projectId FK
    int number "UK with projectId"
    string title
    text description
    enum status "TODO | IN_PROGRESS | DONE"
    enum priority "LOW | MEDIUM | HIGH | URGENT"
    uuid assigneeId FK "nullable, same tenant"
    uuid creatorId FK
  }
```

Notes
- Every tenant-owned table carries `tenantId`. Queries filter by it (ADR-0005).
- `Issue.number` is the per-project sequence (`KMS-12`). It is allocated inside the create transaction.
- Not yet modelled: comments, attachments, activity/audit log, notifications, labels, workflows, sprints.
