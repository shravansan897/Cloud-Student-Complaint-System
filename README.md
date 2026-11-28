# CampusResolve 🎓
## Cloud-Based Student Complaint & Request Management System Using Serverless Architecture

CampusResolve is a cloud-based web application prototype designed to provide college students with a centralized way to submit complaints and requests, and to help administrators review submissions and update their status.

The project was developed as a Third Year B.Sc. Cloud Computing field project at **New Arts, Commerce and Science College, Ahilyanagar**. It uses AWS managed services and a serverless backend to demonstrate authentication, API integration, complaint processing, NoSQL storage, monitoring and Infrastructure as Code.

> **Project status:** Academic prototype. The current public Amazon S3 static website endpoint uses HTTP, not HTTPS. Do not enter real passwords or sensitive student information through that public endpoint. Authenticated functional testing was performed in the local development environment.

---

## Project Information

| Item | Details |
|---|---|
| Project | CampusResolve |
| Project type | Third Year B.Sc. Cloud Computing Field Project |
| Institution | New Arts, Commerce and Science College, Ahilyanagar |
| Cloud platform | Amazon Web Services (AWS) |
| AWS Region | Asia Pacific (Mumbai), `ap-south-1` |
| Frontend | HTML, CSS and JavaScript |
| Backend | Python on AWS Lambda |
| Database | Amazon DynamoDB |
| Infrastructure as Code | Terraform |
| Version control | Git and GitHub |

---

## 1. Problem Statement

College complaints and requests may be raised through verbal communication, handwritten applications or manual follow-ups. Such processes can make it difficult for students to track their submissions and for administrators to maintain an organized view of complaint progress.

CampusResolve demonstrates a centralized digital workflow in which students can submit complaints and view their status, while administrators can review complaint details and update the progress of submitted records.

## 2. Project Objectives

- Develop a web-based complaint and request management portal.
- Provide separate Student and Administrator interfaces.
- Configure user authentication using Amazon Cognito.
- Allow students to submit complaints and view their complaint history.
- Allow administrators to retrieve complaint records, view details and update statuses.
- Store complaint records in Amazon DynamoDB.
- Process application requests through Amazon API Gateway and AWS Lambda.
- Host the static frontend using Amazon S3.
- Monitor backend execution through Amazon CloudWatch.
- Define and manage cloud infrastructure using Terraform.

---

## 3. Key Features

### Student Portal

- Student sign-in through the configured Amazon Cognito user pool.
- Submit a complaint with a title, category and description.
- View previously submitted complaints.
- Track complaint status.
- View relevant dashboard information.

### Administrator Portal

- Separate administrator sign-in and interface.
- View submitted complaint records.
- Search and filter complaint information.
- Open a complaint to view its details.
- Update the complaint status.

### Complaint Status Lifecycle

The prototype uses the following complaint statuses:

| Status | Meaning |
|---|---|
| Pending | Complaint has been submitted and is awaiting review. |
| In Progress | Complaint is being handled. |
| Approved | Request has been approved. |
| Completed | Complaint has been marked as completed. |

---

## 4. AWS Services Used

| Service | Purpose in CampusResolve |
|---|---|
| Amazon S3 | Hosts the static frontend files: `index.html`, `style.css` and `app.js`. |
| Amazon Cognito | Manages user authentication and the Students and Admins user groups. |
| Amazon API Gateway HTTP API | Provides the `/complaints` API route and JWT authorizer. |
| AWS Lambda | Runs the Python backend and processes complaint operations. |
| Amazon DynamoDB | Stores complaint records in the `student-complaints` table. |
| AWS IAM | Provides permissions for AWS service-to-service operations, including the Lambda execution role. |
| Amazon CloudWatch | Receives and retains Lambda execution logs. |
| Terraform | Defines and manages the project's AWS infrastructure. |

---

## 5. System Architecture

CampusResolve follows a browser-based serverless architecture.

1. Amazon S3 delivers the static frontend files to the user's browser.
2. The browser communicates with Amazon Cognito to authenticate the user.
3. Cognito provides authentication tokens. The frontend uses the user's Cognito group information to display the relevant Student or Admin interface.
4. The browser sends complaint-related requests to the API Gateway `/complaints` route with the authentication token.
5. The configured API Gateway JWT authorizer validates the token before the request reaches the Lambda integration.
6. AWS Lambda executes the Python backend logic and communicates with DynamoDB.
7. DynamoDB stores or returns complaint records.
8. Lambda execution logs are sent to Amazon CloudWatch.
9. Terraform defines and manages the AWS resources separately from the live application request flow.

### Architecture Diagram

Place the corrected architecture image at the following path in the repository:

`Documentation/ArchitectureDig/CampusResolve_Corrected_AWS_Architecture.png`

When the image is present, it will appear below:

![CampusResolve AWS Serverless Architecture](Documentation/ArchitectureDig/CampusResolve_Corrected_AWS_Architecture.png)

### Important Authorization Note

The frontend uses Cognito group information to present role-specific interfaces, and API Gateway is configured with a JWT authorizer. Token validation and role-based authorization are separate controls. Before production use, verify that every protected operation and complaint-record access rule is enforced by the backend or an appropriate API authorization mechanism. Hiding a button or menu item in the frontend is not sufficient authorization.

---

## 6. Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python |
| Authentication | Amazon Cognito |
| API | Amazon API Gateway HTTP API |
| Compute | AWS Lambda |
| Database | Amazon DynamoDB |
| Frontend hosting | Amazon S3 |
| Logging and monitoring | Amazon CloudWatch |
| Infrastructure as Code | HashiCorp Terraform |
| Development tools | Visual Studio Code, AWS CLI |
| Version control | Git and GitHub |

### Frontend Design

The interface uses a dark visual style with the following accent palette:

- Jet Black
- Cerulean Blue
- Neon Rose

The interface includes Student and Admin views, complaint forms, complaint history, administrative complaint management, status indicators and complaint-detail views.

---

## 7. Repository Structure

The repository is organized around the frontend, backend, infrastructure configuration, documentation and implementation evidence.

```text
CampusResolve/
│
├── Documentation/
│   ├── ArchitectureDig/
│   │   └── CampusResolve_Corrected_AWS_Architecture.png
│   └── Synopsis/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── app.js
│
├── lambda/
│   └── handler.py
│
├── terraform/
│   ├── main.tf
│   ├── provider.tf
│   ├── api_gateway.tf
│   ├── cognito.tf
│   ├── dynamodb.tf
│   ├── lambda.tf
│   ├── iam.tf
│   ├── cloudwatch.tf
│   └── outputs.tf
│
├── Screenshots/
│   ├── 01-campusresolve-login.png
│   ├── ...
│   ├── 17-terraform-infrastructure-verification.png
│   └── 18-cost-explorer-zero-cost.png
│
├── README.md
└── .gitignore
```

The tree is a guide. Keep the actual filenames and folders consistent with the files present in the final repository.

Do not upload Terraform state files, AWS credentials, secret tokens, private student information, local backups or other sensitive development files to a public repository.

---

## 8. API Operations

The project configures the API Gateway HTTP API with the `/complaints` route and an `ANY` method configuration. The frontend uses the following HTTP methods for complaint operations:

| HTTP method | Route | Application operation |
|---|---|---|
| `POST` | `/complaints` | Submit a complaint. |
| `GET` | `/complaints` | Retrieve complaint records according to the user's permitted access. |
| `PUT` | `/complaints` | Update a complaint status through the administrative workflow. |

The JWT authorizer validates the authentication token at the API layer. The backend must also enforce the appropriate role and record-level access rules for each operation.

---

## 9. Deployment Overview

### Prerequisites

- An AWS account with the permissions required to deploy the project resources.
- AWS CLI installed and configured for the intended AWS account.
- Terraform installed.
- Python installed.
- Git installed.
- A code editor such as Visual Studio Code.

### 9.1 Configure the AWS CLI

Configure the AWS CLI using your own approved local credentials. Do not place access keys or secret keys in this repository or in frontend files.

Check which AWS identity is active before making infrastructure changes:

```bash
aws sts get-caller-identity
```

Confirm that the returned identity belongs to the intended AWS account.

### 9.2 Initialize Terraform

Open a terminal in the Terraform directory:

```bash
cd terraform
```

Initialize the working directory:

```bash
terraform init
```

Format the Terraform configuration:

```bash
terraform fmt
```

Validate the configuration:

```bash
terraform validate
```

Review the proposed infrastructure changes:

```bash
terraform plan
```

Apply only after reviewing the plan and confirming that the target AWS account, region and proposed resource changes are correct:

```bash
terraform apply
```

> **Cost and safety note:** AWS resources may incur charges. Review the Terraform plan and applicable AWS pricing before deployment. Do not run `terraform apply` against an existing environment without understanding the changes it proposes.

### 9.3 Frontend Configuration and Deployment

The frontend consists of:

```text
index.html
style.css
app.js
```

The Cognito user-pool configuration, application client identifier and API Gateway endpoint used by the frontend must match the intended deployed resources.

Upload the frontend files to the dedicated S3 frontend bucket after checking the configuration. Confirm that the uploaded files and browser-cache metadata are correct.

Do not commit private values, passwords, access keys, secret tokens or other credentials.

---

## 10. Implementation Evidence

The `Screenshots/` directory is intended to contain the original evidence captured during implementation and verification.

The repository evidence set contains 18 items:

- Screenshots 01–17: Application and AWS implementation evidence.
- Screenshot 18: AWS Cost Explorer cost evidence captured on 28 November 2026.

Suggested application evidence includes:

- Login interface.
- Student dashboard.
- Complaint submission form.
- Student complaint history.
- Administrator dashboard.
- Complaint management and details.
- Complaint status update.

Suggested AWS evidence includes:

- Amazon S3 frontend hosting.
- Amazon Cognito user pool and user groups.
- API Gateway HTTP API and route configuration.
- Lambda function and configuration.
- DynamoDB table and test records.
- CloudWatch log group and retention configuration.
- Terraform infrastructure verification.

Do not include screenshots containing passwords, access keys, secret tokens, private student information or other sensitive values.

---

## 11. Testing and Results

The application was tested using Student and Administrator test accounts in the local development environment. The S3 website endpoint was separately checked for static hosting and frontend rendering.

| Test case | Recorded result |
|---|---|
| Student authentication workflow | Passed |
| Administrator authentication workflow | Passed |
| Complaint submission | Passed |
| Complaint retrieval | Passed |
| Administrator complaint management | Passed |
| Complaint search and filtering | Passed |
| Complaint details view | Passed |
| Administrator status update | Passed |
| Student status tracking | Passed |
| S3 static website hosting and rendering | Passed |
| Terraform configuration validation | Passed |

### End-to-End Workflow

The following workflow was verified locally:

**Student submits a complaint → Administrator retrieves the complaint → Administrator updates its status → Student views the updated status.**

The application stores complaint records in Amazon DynamoDB.

The test results describe the prototype's verified workflows. They do not represent formal penetration testing, large-scale load testing or production readiness certification.

---

## 12. AWS Cost and Usage Review

AWS Cost Explorer was used to review the six selected CampusResolve-related service categories in the Asia Pacific (Mumbai) region.

| Review setting | Value |
|---|---|
| Date range | 1 October 2026 – 28 November 2026 |
| Granularity | Daily |
| Grouping | Service |
| Region | Asia Pacific (Mumbai), `ap-south-1` |
| Selected services | S3, CloudWatch, Lambda, Cognito, DynamoDB and API Gateway |
| Total displayed cost | **USD 0.00** |

The detailed daily JSON usage export used for statistical analysis covers October 2026. The later Cost Explorer screenshot provides displayed-cost evidence for the extended review period through 28 November 2026; it does not provide raw November daily usage quantities.

Non-zero usage quantities were recorded in the detailed October export even though the selected service cost values were displayed as USD 0.00 at the returned precision. Usage quantities and monetary cost are therefore reported separately.

The AWS account is shared with other workloads. Cost Explorer service and usage-type grouping does not conclusively attribute every usage unit to an individual project resource. Unrelated service categories such as EC2, RDS and Glue were excluded from this project-focused review.

### Cost Explorer Evidence

Save the original 28 November 2026 Cost Explorer screenshot in the repository as:

`Screenshots/18-cost-explorer-zero-cost.png`

This evidence shows the selected service view and its displayed USD 0.00 cost. It is a Cost Explorer screenshot, not proof that an AWS Budgets alert was configured.

---

## 13. Security Considerations and Known Limitations

- The current S3 static website endpoint uses HTTP rather than HTTPS. Do not use it to enter real student or administrator credentials.
- Authenticated functional testing was performed using the local development environment.
- Use HTTPS-enabled hosting and review the public S3 access configuration before any production use.
- Verify role-based authorization and complaint-record access checks in the backend.
- Keep AWS credentials and secret tokens out of the frontend and repository.
- Protect Terraform state files and exclude them from public version control.
- Automated database backups, formal restore testing, multi-region disaster recovery, penetration testing and large-scale load testing have not been verified as completed.

CampusResolve is an academic prototype and should undergo additional security, operational and institutional review before being used with real student records.

---

## 14. Future Enhancements

Potential future improvements include:

- HTTPS-enabled production hosting.
- Automated complaint status notifications.
- Complaint assignment to departments or responsible staff.
- Secure file attachment support.
- Advanced administrative reports and analytics.
- Pagination and database query optimization.
- Automated frontend and Lambda deployment pipeline.
- Tested database backup and recovery procedures.
- Stronger role-based authorization and security testing.
- Improved resource-level cost attribution.

These are proposed enhancements and are not represented as completed features of the current prototype.

---

## 15. Conclusion

CampusResolve demonstrates how AWS serverless technologies can be integrated to develop a student complaint and request management application without maintaining traditional application servers.

The project combines static frontend hosting, authentication, API management, serverless backend processing, NoSQL database storage, monitoring and Infrastructure as Code.

The implementation and testing process provided practical experience with Amazon S3, Amazon Cognito, Amazon API Gateway, AWS Lambda, Amazon DynamoDB, Amazon CloudWatch, IAM and Terraform.

The project also included a usage and cost review using AWS Cost Explorer and documented important security and operational limitations to guide future improvements.

---

**CampusResolve | Cloud-Based Student Complaint & Request Management System**  
*Developed as a Third Year B.Sc. Cloud Computing Field Project.*
