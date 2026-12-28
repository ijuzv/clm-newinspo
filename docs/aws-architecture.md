# AWS Architecture & Infrastructure Map

This document provides a comprehensive diagram and technical breakdown of all AWS resources, networking boundaries, serverless compute functions, data stores, and IAM credential flows in the Contract Lifecycle Management (CLM) platform.

---

## 🏗️ 1. Complete System Architecture Diagram

```mermaid
graph RL
    %% Custom Class Definitions
    classDef client fill:#f2f4f4,stroke:#34495e,stroke-width:2px;
    classDef gateway fill:#ffe6f2,stroke:#b30059,stroke-width:2px;
    classDef compute fill:#fef9e7,stroke:#f39c12,stroke-width:2px;
    classDef storage fill:#e8f8f5,stroke:#00b33c,stroke-width:2px;
    classDef cdn fill:#f5eef8,stroke:#8e44ad,stroke-width:2px;
    classDef queue fill:#ffe6e6,stroke:#cc0000,stroke-width:2px;

    %% ----------------------------------------------------
    %% RIGHT SIDE: CLIENTS & FRONTEND ENTRY (Right)
    %% ----------------------------------------------------
    subgraph Clients ["Clients & Users (Far Right)"]
        Client_Web["Web App Browsers"]:::client
        Client_API["API Consumers / Postman"]:::client
    end

    subgraph EdgeDelivery ["Edge & DNS Tier (Middle-Right)"]
        Route53["Route 53 DNS & ACM"]:::cdn
        CloudFront["CloudFront CDN"]:::cdn
        S3_Web["S3 Static Web Hosting"]:::storage
        APIGW["API Gateway HTTP API v2"]:::gateway
    end

    %% ----------------------------------------------------
    %% CENTER: SERVERLESS COMPUTE & WORKERS
    %% ----------------------------------------------------
    subgraph ComputeTier ["Serverless Compute Tier (Center VPC)"]
        direction TB
        ApiLambda["Client / Admin API Lambda"]:::compute
        WorkerLambda["Notification Worker Lambda"]:::compute
        MigrateLambda["DB Migrate ECR Container Lambda"]:::compute
    end

    subgraph Eventing ["Async Triggers & Queues (Center Ops)"]
        EventBridge["EventBridge Cron Trigger"]:::gateway
        SQS_DLQ["SQS Dead Letter Queue"]:::queue
        SES["Amazon SES Email Service"]:::gateway
    end

    %% ----------------------------------------------------
    %% LEFT SIDE: DATA STORES & SECRETS MANAGER (Far Left)
    %% ----------------------------------------------------
    subgraph StorageTier ["Data Layer & Secret Management (Far Left)"]
        direction TB
        Aurora["Aurora PostgreSQL Cluster"]:::storage
        SecretsDB["Secrets Manager: DB Credentials"]:::gateway
        SecretsApp["Secrets Manager: App Secrets"]:::gateway
        S3_Docs["S3 Documents Bucket"]:::storage
    end

    %% ====================================================
    %% FLOW CONNECTIONS (RIGHT-TO-CENTER-TO-LEFT)
    %% ====================================================

    %% 1. Web & API Traffic Flow (Right -> Center)
    Client_Web -->|1. DNS Resolution| Route53
    Route53 -->|2. Route SPA Traffic| CloudFront
    CloudFront -->|3. Fetch Static Assets| S3_Web

    Client_API & Client_Web -->|1. HTTPS API Calls| APIGW
    APIGW -->|2. Invoke Handler Proxy| ApiLambda

    %% 2. Compute to Data Layer Flow (Center -> Left)
    ApiLambda -->|3a. Read/Write Data| Aurora
    ApiLambda -->|3b. Cold-Start DB Secrets| SecretsDB
    ApiLambda -->|3c. Cold-Start App Secrets| SecretsApp
    ApiLambda -->|3d. Upload/Presign Docs| S3_Docs

    %% 3. Async Notification Worker Flow (Center -> Left)
    EventBridge -->|1. Trigger Every 1 Min| WorkerLambda
    WorkerLambda -->|2a. Poll Outbox & Log Attempts| Aurora
    WorkerLambda -->|2b. Cold-Start Credentials| SecretsDB
    WorkerLambda -->|3. Dispatch Emails| SES
    WorkerLambda -.->|4. Dead Letter Queue on Failure| SQS_DLQ

    %% 4. DB Migration Flow (Center -> Left)
    MigrateLambda -->|1. Apply Schema Migrations| Aurora
    MigrateLambda -->|2. Fetch Credentials| SecretsDB

    %% Subgraph Styling Definitions
    style Clients fill:#fbfcfc,stroke:#7f8c8d,stroke-width:1px,stroke-dasharray: 5 5;
    style EdgeDelivery fill:#fdfefe,stroke:#95a5a6,stroke-width:1px;
    style ComputeTier fill:#fdfefe,stroke:#f39c12,stroke-width:2px;
    style Eventing fill:#fbfcfc,stroke:#7f8c8d,stroke-width:1px;
    style StorageTier fill:#f9ebea,stroke:#c0392b,stroke-width:2px;
```

---

## 🎨 1.5. Draw.io (AWS 2026 / AWS 4) Diagram Code

You can open the dedicated file [`docs/aws-architecture.drawio`](file:///c:/Users/SST/LocalCodes/CLM/contract-lifecycle-management/docs/aws-architecture.drawio) directly in **Draw.io** ([app.diagrams.net](https://app.diagrams.net)) or copy the XML code snippet below into **Draw.io** (**File > Import from > Device** or **Arrange > Insert > Advanced > XML**):

```xml
<mxfile host="app.diagrams.net" modified="2026-07-24T08:56:57.000Z" agent="Antigravity" version="24.0.0" type="device">
  <diagram id="aws-clm-architecture" name="AWS Architecture (AWS 2026 / AWS4)">
    <mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1600" pageHeight="1100" math="0" shadow="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />

        <!-- Subgraph / Group: Clients -->
        <mxCell id="grp_clients" value="Clients &amp; Users" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#F8F9FA;strokeColor=#9E9E9E;dashed=1;dashPattern=5 5;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#333333;" vertex="1" parent="1">
          <mxGeometry x="40" y="80" width="220" height="660" as="geometry" />
        </mxCell>

        <!-- Subgraph / Group: Edge & DNS -->
        <mxCell id="grp_edge" value="Edge &amp; DNS Tier" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#F4F5F7;strokeColor=#7B1FA2;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#4A148C;" vertex="1" parent="1">
          <mxGeometry x="300" y="80" width="260" height="660" as="geometry" />
        </mxCell>

        <!-- Subgraph / Group: Async Triggers & Queues -->
        <mxCell id="grp_eventing" value="Async Triggers &amp; Queues" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFF8E1;strokeColor=#FFA000;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#FF6F00;" vertex="1" parent="1">
          <mxGeometry x="600" y="80" width="240" height="320" as="geometry" />
        </mxCell>

        <!-- Subgraph / Group: Compute VPC -->
        <mxCell id="grp_compute" value="Serverless Compute Tier (VPC)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFF3E0;strokeColor=#F57C00;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#E65100;" vertex="1" parent="1">
          <mxGeometry x="870" y="80" width="290" height="660" as="geometry" />
        </mxCell>

        <!-- Subgraph / Group: External Messaging -->
        <mxCell id="grp_messaging" value="External Services" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFEBEE;strokeColor=#D32F2F;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#B71C1C;" vertex="1" parent="1">
          <mxGeometry x="1200" y="80" width="340" height="180" as="geometry" />
        </mxCell>

        <!-- Subgraph / Group: Data & Secrets -->
        <mxCell id="grp_storage" value="Data Layer &amp; Secrets Management" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#E8F5E9;strokeColor=#388E3C;strokeWidth=2;align=left;verticalAlign=top;spacingLeft=15;spacingTop=10;fontSize=14;fontStyle=1;fontColor=#1B5E20;" vertex="1" parent="1">
          <mxGeometry x="1200" y="280" width="340" height="460" as="geometry" />
        </mxCell>

        <!-- Client Nodes -->
        <mxCell id="client_web" value="Web App Browsers" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#232F3E;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.client;" vertex="1" parent="1">
          <mxGeometry x="115" y="160" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="client_api" value="API Consumers / Postman" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#232F3E;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.user;" vertex="1" parent="1">
          <mxGeometry x="115" y="440" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Edge Nodes -->
        <mxCell id="route53" value="Route 53 DNS &amp; ACM" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#8C4FFF;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.route_53;" vertex="1" parent="1">
          <mxGeometry x="390" y="150" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="cloudfront" value="CloudFront CDN" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#8C4FFF;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.cloudfront;" vertex="1" parent="1">
          <mxGeometry x="340" y="300" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="s3_web" value="S3 Web Hosting" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#E05243;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.bucket;" vertex="1" parent="1">
          <mxGeometry x="460" y="300" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="apigw" value="API Gateway HTTP API v2" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#E7157B;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.api_gateway;" vertex="1" parent="1">
          <mxGeometry x="390" y="480" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Eventing Nodes -->
        <mxCell id="eventbridge" value="EventBridge Cron" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#E7157B;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.eventbridge;" vertex="1" parent="1">
          <mxGeometry x="685" y="140" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="sqs_dlq" value="SQS Dead Letter Queue" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#E7157B;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.sqs;" vertex="1" parent="1">
          <mxGeometry x="685" y="270" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Compute Nodes -->
        <mxCell id="api_lambda" value="Client / Admin API Lambda" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#ED7100;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.lambda;" vertex="1" parent="1">
          <mxGeometry x="980" y="160" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="worker_lambda" value="Notification Worker Lambda" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#ED7100;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.lambda;" vertex="1" parent="1">
          <mxGeometry x="980" y="350" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="migrate_lambda" value="DB Migrate ECR Lambda" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#ED7100;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.lambda;" vertex="1" parent="1">
          <mxGeometry x="980" y="550" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Messaging / External Nodes -->
        <mxCell id="ses" value="Amazon SES Email" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#DD344C;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.ses;" vertex="1" parent="1">
          <mxGeometry x="1335" y="130" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Storage & Secrets Nodes -->
        <mxCell id="aurora" value="Aurora Postgres DB" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#3F8624;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.aurora;" vertex="1" parent="1">
          <mxGeometry x="1250" y="340" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="secrets_db" value="Secrets Manager: DB" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#DD344C;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.secrets_manager;" vertex="1" parent="1">
          <mxGeometry x="1410" y="340" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="secrets_app" value="Secrets Manager: App" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#DD344C;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.secrets_manager;" vertex="1" parent="1">
          <mxGeometry x="1410" y="550" width="70" height="70" as="geometry" />
        </mxCell>

        <mxCell id="s3_docs" value="S3 Documents Bucket" style="outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#E05243;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=1;aspect=fixed;pointerEvents=1;shape=mxgraph.aws4.bucket;" vertex="1" parent="1">
          <mxGeometry x="1250" y="550" width="70" height="70" as="geometry" />
        </mxCell>

        <!-- Connections -->
        <mxCell id="e1" value="1. DNS Resolution" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#1565C0;strokeWidth=2;fontSize=11;fontColor=#1565C0;" edge="1" parent="1" source="client_web" target="route53">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e2" value="2. Route SPA" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#6A1B9A;strokeWidth=2;fontSize=11;fontColor=#6A1B9A;" edge="1" parent="1" source="route53" target="cloudfront">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e3" value="3. Static Assets" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#6A1B9A;strokeWidth=2;fontSize=11;fontColor=#6A1B9A;" edge="1" parent="1" source="cloudfront" target="s3_web">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e4" value="1. HTTPS API Calls" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#AD1457;strokeWidth=2;fontSize=11;fontColor=#AD1457;" edge="1" parent="1" source="client_api" target="apigw">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e4b" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#AD1457;strokeWidth=2;fontSize=11;fontColor=#AD1457;" edge="1" parent="1" source="client_web" target="apigw">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e5" value="2. Invoke Proxy" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#E65100;strokeWidth=2;fontSize=11;fontColor=#E65100;" edge="1" parent="1" source="apigw" target="api_lambda">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e6" value="Read/Write" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#2E7D32;strokeWidth=2;fontSize=11;fontColor=#2E7D32;" edge="1" parent="1" source="api_lambda" target="aurora">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e7" value="DB Credentials" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#C62828;strokeWidth=2;fontSize=11;fontColor=#C62828;" edge="1" parent="1" source="api_lambda" target="secrets_db">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e8" value="App Secrets" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#C62828;strokeWidth=2;fontSize=11;fontColor=#C62828;" edge="1" parent="1" source="api_lambda" target="secrets_app">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e9" value="Presign/Upload" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#D84315;strokeWidth=2;fontSize=11;fontColor=#D84315;" edge="1" parent="1" source="api_lambda" target="s3_docs">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e10" value="1 Min Cron Trigger" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#EF6C00;strokeWidth=2;fontSize=11;fontColor=#EF6C00;" edge="1" parent="1" source="eventbridge" target="worker_lambda">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e11" value="Poll Outbox" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#2E7D32;strokeWidth=2;fontSize=11;fontColor=#2E7D32;" edge="1" parent="1" source="worker_lambda" target="aurora">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e12" value="Fetch Secret" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#C62828;strokeWidth=2;fontSize=11;fontColor=#C62828;" edge="1" parent="1" source="worker_lambda" target="secrets_db">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e13" value="Dispatch Emails" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#AD1457;strokeWidth=2;fontSize=11;fontColor=#AD1457;" edge="1" parent="1" source="worker_lambda" target="ses">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e14" value="DLQ on Failure" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#C62828;strokeWidth=2;dashed=1;fontSize=11;fontColor=#C62828;" edge="1" parent="1" source="worker_lambda" target="sqs_dlq">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e15" value="Schema Migration" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#2E7D32;strokeWidth=2;fontSize=11;fontColor=#2E7D32;" edge="1" parent="1" source="migrate_lambda" target="aurora">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e16" value="DB Credentials" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#C62828;strokeWidth=2;fontSize=11;fontColor=#C62828;" edge="1" parent="1" source="migrate_lambda" target="secrets_db">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

---

## 🔄 2. End-to-End Request & Secrets Resolution Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser / Postman
    participant R53 as Route 53 DNS
    participant APIGW as API Gateway (v2)
    participant Lambda as Client API (Node.js 22 Lambda)
    participant SM as AWS Secrets Manager
    participant RDS as Aurora Postgres DB
    participant S3 as S3 Documents Bucket

    Client->>R53: Request https://acme-clm.dev-api.sstcloud.app/api/...
    R53->>APIGW: Route custom domain via Alias A Record
    APIGW->>APIGW: Verify CORS Preflight (GET, POST, PUT, PATCH, DELETE)
    APIGW->>Lambda: Forward HTTP Request to main.handler (Proxy)

    alt Container Cold Start (Init Phase)
        Lambda->>SM: GetSecretValue(DATABASE_SECRET_ARN)
        SM-->>Lambda: Return DB Username, Password, Host
        Lambda->>SM: GetSecretValue(APP_SECRETS_ARN)
        SM-->>Lambda: Return App Secrets JSON (BETTER_AUTH_SECRET, GCP JSON, etc.)
        Lambda->>Lambda: Write inline GCP JSON to /tmp/gcp-service-account.json
        Lambda->>RDS: Establish Prisma Database Pool Connection (max 10)
    else Warm Invocation
        Lambda->>Lambda: Reuse cachedServer, open DB Pool & process.env
    end

    Lambda->>RDS: Execute SQL Queries (Prisma Client)
    RDS-->>Lambda: Return Records
    
    opt Document Upload / Presigned URL
        Lambda->>Lambda: Generate S3 Presigned PUT URL using native IAM Role (ASIA...)
        Lambda-->>Client: Return Presigned Upload URL
        Client->>S3: PUT /acme/Submissions/... (Direct Upload)
        S3-->>Client: 200 OK
    end

    Lambda-->>APIGW: Return Response Payload
    APIGW-->>Client: 200 OK Response
```

---

## 📬 3. Async Notification Worker Execution Flow

```mermaid
sequenceDiagram
    autonumber
    participant EB as EventBridge Cron (1 min)
    participant Worker as Notification Worker Lambda
    participant SM as AWS Secrets Manager
    participant RDS as Aurora Postgres DB
    participant SES as Amazon SES (ap-southeast-2)
    participant DLQ as SQS Dead Letter Queue

    EB->>Worker: Trigger Event (Rate: 1 minute)
    
    opt Cold Start Init
        Worker->>SM: Fetch DB Credentials via DATABASE_SECRET_ARN
        SM-->>Worker: Return DB Credentials
        Worker->>RDS: Connect to Tenant DB
    end

    Worker->>RDS: Poll pending items from "NotificationOutbox"
    RDS-->>Worker: Return Pending Tasks

    loop For Each Pending Notification
        Worker->>Worker: Resolve Recipients & Render Template
        Worker->>SES: SendEmailCommand (From: no-reply@dev.sstcloud.app)
        alt Success
            SES-->>Worker: 200 OK (MessageID)
            Worker->>RDS: Update Outbox status -> 'published' & record DeliveryAttempt
        else Failure (e.g., Throttle / Invalid Address)
            Worker->>RDS: Increment attemptCount & record Error
            opt Exceeded Max Retries (5)
                Worker->>DLQ: Send Failed Message to SQS DLQ (14-day retention)
            end
        end
    end
```

---

## 🛡️ 4. AWS Security & IAM Role Boundaries

| Resource | Identity / Role | Granted IAM Permissions | Target Resource |
| :--- | :--- | :--- | :--- |
| **Client API Lambda** | `ApiApiFunctionServiceRole` | `secretsmanager:GetSecretValue`<br>`s3:GetObject`, `s3:PutObject`<br>`ec2:CreateNetworkInterface` | `acme/dev/database-*`<br>`acme/dev/app-secrets-*`<br>`dev-apsoutheast2-acme-clm-storagedocumentsbucket* |
| **Notification Worker** | `NotificationWorkerServiceRole` | `secretsmanager:GetSecretValue`<br>`ses:SendEmail`, `ses:SendRawEmail`<br>`sqs:SendMessage` | `acme/dev/database-*`<br>`*` (SES identities)<br>`dev-apsoutheast2-acme-clm-NotificationWorkerDlq*` |
| **DB Migrate Lambda** | `DatabaseMigrateServiceRole` | `secretsmanager:GetSecretValue`<br>`ec2:CreateNetworkInterface` | `acme/dev/database-*`<br>VPC Private Subnets |

---

## 📁 5. Environment Variables & Runtime Resolution Matrix

| Environment Variable | Source | Handled By |
| :--- | :--- | :--- |
| **`DATABASE_SECRET_ARN`** | CDK Stack Output | Injected into Lambda env by CDK |
| **`APP_SECRETS_ARN`** | CDK Stack Output | Injected into Lambda env by CDK |
| **`STORAGE_BUCKET_NAME`** | CDK Construct | Injected into Lambda env by CDK |
| **`AWS_REGION`** | AWS Lambda Runtime | Automatically injected natively (`ap-southeast-2`) |
| **`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`** | AWS IAM Execution Role | Temporary credentials starting with `ASIA...` (native role, not overridden) |
| **`BETTER_AUTH_SECRET`** | AWS Secrets Manager | Loaded dynamically at cold start from `APP_SECRETS_ARN` |
| **`GOOGLE_APPLICATION_CREDENTIALS`** | AWS Secrets Manager / Asset | Loaded from `APP_SECRETS_ARN` & written to `/tmp/gcp-service-account.json` |
