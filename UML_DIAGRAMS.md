# Horizon — Unified Modeling Language (UML) & System Architecture Specification

This document provides the formal **Unified Modeling Language (UML) Diagrams** for the Horizon Project Management & Client Collaboration Platform. These diagrams illustrate the structural, behavioral, and architectural patterns of the system according to enterprise software engineering standards.

---

## Table of Contents
1. [UML Class Diagram (Domain Model)](#1-uml-class-diagram-domain-model)
2. [Entity-Relationship Diagram (Database Schema)](#2-entity-relationship-diagram-database-schema)
3. [UML Sequence Diagram: Authentication & Redis Rate Limiting](#3-uml-sequence-diagram-authentication--redis-rate-limiting)
4. [UML Sequence Diagram: Real-Time Collaborative Task Mutation](#4-uml-sequence-diagram-real-time-collaborative-task-mutation)
5. [UML State Machine Diagram: Task Lifecycle & Cron Overdue Check](#5-uml-state-machine-diagram-task-lifecycle)
6. [UML Component & N-Tier Architecture Diagram](#6-uml-component--n-tier-architecture-diagram)
7. [UML Use Case Diagram (Role-Based Access Control)](#7-uml-use-case-diagram-role-based-access-control)

---

## 1. UML Class Diagram (Domain Model)

The Class Diagram illustrates the object-oriented structure of Horizon, detailing domain entities, attributes, type definitions, and structural associations.

```mermaid
classDiagram
    direction TB

    class Role {
        <<enumeration>>
        ADMIN
        PROJECT_MANAGER
        DEVELOPER
    }

    class TaskStatus {
        <<enumeration>>
        TODO
        IN_PROGRESS
        IN_REVIEW
        DONE
    }

    class Priority {
        <<enumeration>>
        LOW
        MEDIUM
        HIGH
        CRITICAL
    }

    class NotificationType {
        <<enumeration>>
        TASK_ASSIGNED
        TASK_IN_REVIEW
    }

    class User {
        +String id
        +String name
        +String email
        +String passwordHash
        +Role role
        +DateTime createdAt
        +DateTime updatedAt
        +DateTime lastSeenAt
        +Boolean isActive
        +login(credentials)
        +updateProfile()
        +changeRole()
    }

    class Client {
        +String id
        +String name
        +String email
        +String company
        +DateTime createdAt
        +DateTime updatedAt
        +createProject()
    }

    class Project {
        +String id
        +String name
        +String description
        +String clientId
        +String ownerId
        +DateTime createdAt
        +DateTime updatedAt
        +assignOwner()
        +addTask()
    }

    class Task {
        +String id
        +String title
        +String description
        +String projectId
        +String assignedDeveloperId
        +TaskStatus status
        +Priority priority
        +DateTime dueDate
        +Boolean isOverdue
        +DateTime createdAt
        +DateTime updatedAt
        +updateStatus(newStatus)
        +assignDeveloper(devId)
        +markOverdue()
    }

    class ActivityLog {
        +String id
        +String projectId
        +String taskId
        +String userId
        +String action
        +TaskStatus previousStatus
        +TaskStatus newStatus
        +String description
        +DateTime createdAt
    }

    class Notification {
        +String id
        +String recipientId
        +String actorId
        +String taskId
        +String projectId
        +NotificationType type
        +String message
        +Boolean isRead
        +DateTime createdAt
        +DateTime readAt
        +markAsRead()
    }

    class RefreshToken {
        +String id
        +String userId
        +String tokenHash
        +DateTime expiresAt
        +DateTime revokedAt
        +DateTime createdAt
        +isValid()
        +revoke()
    }

    User "1" --> "0..*" Project : owns
    User "1" --> "0..*" Task : assignedTo
    User "1" --> "0..*" ActivityLog : generates
    User "1" --> "0..*" Notification : receives
    User "1" --> "0..*" RefreshToken : maintains
    User --> Role

    Client "1" --> "0..*" Project : commissions

    Project "1" --> "0..*" Task : contains
    Project "1" --> "0..*" ActivityLog : logs

    Task "1" --> "0..*" ActivityLog : tracks
    Task --> TaskStatus
    Task --> Priority

    Notification --> NotificationType
```

---

## 2. Entity-Relationship Diagram (Database Schema)

This ER Diagram defines the relational schema implemented in PostgreSQL via Prisma ORM, specifying primary keys (PK), foreign keys (FK), cardinalities, and constraints.

```mermaid
erDiagram
    USER ||--o{ PROJECT : "owns"
    USER ||--o{ TASK : "assigned_to"
    USER ||--o{ ACTIVITY_LOG : "creates"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ REFRESH_TOKEN : "owns"

    CLIENT ||--o{ PROJECT : "funds"
    PROJECT ||--o{ TASK : "contains"
    PROJECT ||--o{ ACTIVITY_LOG : "aggregates"
    TASK ||--o{ ACTIVITY_LOG : "generates"

    USER {
        uuid id PK
        string name
        string email UK
        string passwordHash
        enum role
        boolean isActive
        datetime lastSeenAt
        datetime createdAt
        datetime updatedAt
    }

    CLIENT {
        uuid id PK
        string name
        string email
        string company
        datetime createdAt
        datetime updatedAt
    }

    PROJECT {
        uuid id PK
        string name
        string description
        uuid clientId FK
        uuid ownerId FK
        datetime createdAt
        datetime updatedAt
    }

    TASK {
        uuid id PK
        string title
        string description
        uuid projectId FK
        uuid assignedDeveloperId FK
        enum status
        enum priority
        datetime dueDate
        boolean isOverdue
        datetime createdAt
        datetime updatedAt
    }

    ACTIVITY_LOG {
        uuid id PK
        uuid projectId FK
        uuid taskId FK
        uuid userId FK
        string action
        enum previousStatus
        enum newStatus
        string description
        datetime createdAt
    }

    NOTIFICATION {
        uuid id PK
        uuid recipientId FK
        uuid actorId FK
        uuid taskId
        uuid projectId
        enum type
        string message
        boolean isRead
        datetime createdAt
        datetime readAt
    }

    REFRESH_TOKEN {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt
        datetime createdAt
    }
```

---

## 3. UML Sequence Diagram: Authentication & Redis Rate Limiting

This sequence model illustrates the **Zero-RAM Distributed Rate Limiting** and **Dual-Token Pattern** executed during client authentication.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client (React Browser)
    participant RateLimiter as authRateLimiter Middleware
    participant Redis as Redis Cluster (Upstash / Docker)
    participant Controller as AuthController
    participant Service as UserService
    participant DB as PostgreSQL (Prisma)
    participant Crypto as Bcrypt & JWT Engine

    Client->>RateLimiter: POST /api/auth/login {email, password}
    
    critical Distributed Rate Limit Check
        RateLimiter->>Redis: EVAL Lua Script (INCR & PEXPIRE ratelimit:auth:ip, 900s)
        Redis-->>RateLimiter: [currentCount, remainingTTL]
        
        alt currentCount > 10
            RateLimiter-->>Client: HTTP 429 Too Many Requests (Retry-After: 900)
        else currentCount <= 10
            RateLimiter->>Controller: next() (Headers: RateLimit-Remaining)
        end
    end

    Controller->>Service: login(email, password)
    Service->>DB: prisma.user.findUnique({ email })
    DB-->>Service: UserRecord (with passwordHash)

    Service->>Crypto: bcrypt.compare(password, passwordHash)
    Crypto-->>Service: isMatch (true)

    Service->>Crypto: generateAccessToken(user) [15m TTL]
    Crypto-->>Service: accessToken (JWT string)

    Service->>Crypto: generateRefreshToken() [7d TTL]
    Crypto-->>Service: rawRefreshToken

    Service->>DB: prisma.refreshToken.create({ tokenHash, userId, expiresAt })
    DB-->>Service: RefreshTokenRecord

    Service-->>Controller: { accessToken, refreshToken, user }
    Controller-->>Client: HTTP 200 OK<br/>Set-Cookie: refreshToken (HttpOnly, Secure, SameSite)<br/>Body: { accessToken, user }
```

---

## 4. UML Sequence Diagram: Real-Time Collaborative Task Mutation

This diagram details the full round-trip execution of a task status change, database audit logging, and **Socket.IO Room-Partitioned Broadcasting** to concurrent users.

```mermaid
sequenceDiagram
    autonumber
    actor DevA as Developer A (User)
    participant ClientA as Browser A (React + Query)
    participant Auth as Auth & RBAC Middleware
    participant TaskCtrl as TaskController
    participant TaskSvc as TaskService
    participant DB as PostgreSQL (Prisma Pool)
    participant SocketServer as Socket.IO Server
    participant ProjectRoom as Socket Room: project:projectId
    actor DevB as Developer B (Browser B)

    DevA->>ClientA: Drags Task to "IN_PROGRESS"
    ClientA->>Auth: PATCH /api/tasks/:id/status { status: "IN_PROGRESS" }<br/>Header: Bearer JWT

    Auth->>Auth: verifyAccessToken(JWT) & authorizeTaskAccess()
    Auth->>TaskCtrl: next()
    TaskCtrl->>TaskSvc: updateStatus(taskId, userId, "IN_PROGRESS")

    rect rgb(240, 248, 255)
        note over TaskSvc,DB: Atomic Serialized Database Transaction
        TaskSvc->>DB: prisma.task.update({ where: { id }, data: { status } })
        TaskSvc->>DB: prisma.activityLog.create({ action: "STATUS_CHANGED", ... })
        DB-->>TaskSvc: updatedTask & newActivityLog
    end

    TaskSvc->>SocketServer: emitTaskUpdated(projectId, updatedTask)
    SocketServer->>ProjectRoom: to("project:123").emit("task:updated", updatedTask)
    
    par Instant Client Confirmation
        TaskSvc-->>TaskCtrl: Success Result
        TaskCtrl-->>ClientA: HTTP 200 OK { data: updatedTask }
        ClientA->>ClientA: TanStack Query: Local Cache Synchronized
    and Real-Time Web Push to Peer
        ProjectRoom-->>DevB: WebSocket Push: "task:updated"
        DevB->>DevB: Invalidate Cache & Rerender Kanban Column
    end
```

---

## 5. UML State Machine Diagram: Task Lifecycle

This statechart defines the finite states of a Task entity, valid state transitions, trigger events, and background cron daemon monitoring.

```mermaid
stateDiagram-v2
    [*] --> TODO : Task Created (PM / Admin)

    state "TODO" as TODO {
        [*] --> Unassigned
        Unassigned --> Assigned : assignDeveloper(id)
        Assigned --> [*]
    }

    TODO --> IN_PROGRESS : developerStartsWork()
    IN_PROGRESS --> TODO : developerReverts()

    IN_PROGRESS --> IN_REVIEW : submitForReview()
    IN_REVIEW --> IN_PROGRESS : rejectedByPM(feedback)
    
    IN_REVIEW --> DONE : approvedByPM()
    TODO --> DONE : quickResolve(Admin/PM)
    IN_PROGRESS --> DONE : directComplete()

    DONE --> TODO : reopenTask()

    state "Background Daemon (Overdue Check)" as OverdueCron {
        [*] --> Monitoring : cron(0 * * * *)
        Monitoring --> FlagOverdue : dueDate < NOW() and status != DONE
        FlagOverdue --> Monitoring : isOverdue = true
    }

    TODO --> OverdueCron : monitored
    IN_PROGRESS --> OverdueCron : monitored
    IN_REVIEW --> OverdueCron : monitored

    DONE --> [*] : Archived / Project Closed
```

---

## 6. UML Component & N-Tier Architecture Diagram

This component model illustrates Horizon's **Separation of Concerns**, mapping physical packages across Presentation, API Gateway, Business Logic, Data Access, and Storage tiers.

```mermaid
flowchart TD
    subgraph Presentation_Tier ["Client Tier (React 18 + Vite SPA)"]
        UI["UI Views (Pages & Modals)"]
        Components["Tailwind CSS + Lucide Icons"]
        State["Zustand Store (Auth & Theme)"]
        QueryCache["TanStack Query (Async Server State)"]
        Audio["Web Audio API Synthesizer (Chimes)"]
        SocketClient["Socket.IO Client (Real-Time Events)"]
    end

    subgraph Gateway_Tier ["API Gateway & Security Middleware"]
        Helmet["Helmet (CSP & Security Headers)"]
        Cors["CORS (Dynamic Allowed Origins)"]
        BodyCookie["Body & Cookie Parsers"]
        RateLimiter["Redis Rate Limiter (Atomic Lua)"]
        AuthMiddleware["JWT Authentication Middleware"]
        RBAC["Role-Based Access Control (RBAC)"]
    end

    subgraph Application_Tier ["Application / Business Logic Tier"]
        AuthCtrl["Auth Controller & Service"]
        TaskCtrl["Task Controller & Service"]
        ProjCtrl["Project Controller & Service"]
        ClientCtrl["Client Controller & Service"]
        UserCtrl["User Controller & Service"]
        CronDaemon["Node-Cron Background Daemon (Overdue Checker)"]
    end

    subgraph Data_Access_Tier ["Data Access Tier (Repository Pattern)"]
        TaskRepo["TaskRepository"]
        ProjRepo["ProjectRepository"]
        UserRepo["UserRepository"]
        ClientRepo["ClientRepository"]
        PrismaClient["Prisma ORM Client (Type-Safe Query Builder)"]
    end

    subgraph Infrastructure_Tier ["Infrastructure & Persistence Tier"]
        RedisCluster[("Upstash / Docker Redis\n(Distributed Cache & Rate Limiting)")]
        PostgreSQL[("PostgreSQL Database\n(Neon Pooler / Supabase)")]
        SocketServer["Socket.IO Server Engine"]
    end

    %% Wiring
    Presentation_Tier <--> |"HTTPS REST API (JSON)"| Gateway_Tier
    SocketClient <--> |"WSS (WebSockets)"| SocketServer

    Gateway_Tier --> Application_Tier
    Application_Tier --> Data_Access_Tier
    RateLimiter <--> |"TLS TCP (rediss://)"| RedisCluster

    Data_Access_Tier --> PrismaClient
    PrismaClient <--> |"TCP Port 5432 (Pool)"| PostgreSQL
    Application_Tier -.-> |"Broadcast Events"| SocketServer
```

---

## 7. UML Use Case Diagram (Role-Based Access Control)

This diagram specifies functional capabilities and permission boundaries partitioned across the 4 primary actors: **Admin**, **Project Manager (PM)**, **Developer**, and the autonomous **System Cron Worker**.

```mermaid
flowchart LR
    %% Actors
    Admin(["Admin 👤"])
    PM(["Project Manager 👤"])
    Dev(["Developer 👤"])
    Cron(["System Cron 🤖"])

    subgraph Horizon_System ["Horizon Platform Boundaries"]
        %% Auth
        UC_Login(("Login & Acquire Dual-Token"))
        UC_Refresh(("Refresh Expired Session"))
        
        %% Admin Only
        UC_ManageUsers(("Create & Deactivate Users"))
        UC_ChangeRoles(("Modify User System Roles"))
        UC_ManageClients(("Create & Manage Clients"))
        
        %% PM & Admin
        UC_CreateProject(("Create & Configure Projects"))
        UC_AssignPM(("Assign Project Ownership"))
        UC_CreateTask(("Create & Assign Tasks"))
        UC_DeleteTask(("Delete Project Tasks"))
        UC_ApproveReview(("Approve Task in Review"))
        
        %% Developer
        UC_ViewTasks(("View Assigned Tasks"))
        UC_UpdateStatus(("Update Task Status (TODO -> IN_PROGRESS -> REVIEW)"))
        UC_AudioChime(("Hear Real-Time Notification Chimes"))
        
        %% System
        UC_AutoOverdue(("Automatically Mark Overdue Tasks"))
        UC_ActivityAudit(("Record Audit Log History"))
    end

    %% Relationships Admin
    Admin --> UC_Login
    Admin --> UC_ManageUsers
    Admin --> UC_ChangeRoles
    Admin --> UC_ManageClients
    Admin --> UC_CreateProject
    Admin --> UC_CreateTask
    Admin --> UC_DeleteTask

    %% Relationships PM
    PM --> UC_Login
    PM --> UC_CreateProject
    PM --> UC_CreateTask
    PM --> UC_ApproveReview
    PM --> UC_DeleteTask

    %% Relationships Dev
    Dev --> UC_Login
    Dev --> UC_ViewTasks
    Dev --> UC_UpdateStatus
    Dev --> UC_AudioChime

    %% Relationships System
    Cron --> UC_AutoOverdue
    UC_UpdateStatus -.-> |"includes"| UC_ActivityAudit
    UC_CreateTask -.-> |"includes"| UC_ActivityAudit
```

---

## Key UML Design Highlights for Viva / Presentation Defense:

1. **Strict N-Tier Separation:** Controllers handle HTTP validation, Services execute business rules, and Repositories isolate Prisma SQL queries.
2. **Stateless Scalability:** Redis offloading ensures the presentation and API tiers maintain a zero-RAM footprint for authentication state.
3. **Decoupled Real-Time Architecture:** Sockets do not query the database; they push serialized payloads delivered directly by the application service layer upon successful transaction commits.
4. **ACID Relational Integrity:** All project-to-task relationships enforce cascading deletes and indexed foreign key references for optimal query execution plans.
