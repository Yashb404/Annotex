Below is a **clean, end-to-end product + engineering blueprint for the Annotex project**, following _exactly_ the structure you listed.  
This is written so you can **directly reuse sections** in your lab report, PPT, or design doc.

---

# **ANNOTEX — Product & Technical Blueprint**

---

## 1️⃣ Goal

### Why am I making this?

High-quality labeled data is critical for machine learning systems, but existing labeling platforms:

- Lack transparency in contributor performance
    
- Provide delayed or opaque payouts
    
- Offer limited visibility into data quality
    

Annotex is built to **create a transparent, incentive-driven data labeling workflow** with measurable quality metrics.

---

### Who is it for?

- **Dataset creators / researchers** who need labeled data
    
- **Students / contributors** who want fair, trackable rewards
    
- **ML teams** who care about dataset quality and accountability
    

---

### What gives it value?

- Transparent task completion and payouts
    
- Real-time analytics on label quality
    
- Low barrier to participation
    
- Clear linkage between contribution and reward
    

---

## 2️⃣ User Stories (User Perspective)

### Contributor (Annotator)

1. As a user, I can sign up and log in
    
2. I can view available labeling tasks
    
3. I can select a task and read instructions
    
4. I can submit labels for a task
    
5. I can see whether my label was accepted or rejected
    
6. I can track how many tasks I’ve completed
    
7. I can view my earnings history
    
8. I can connect my crypto wallet
    
9. I can receive payouts after task validation
    

---

### Admin / Task Creator

10. As an admin, I can create labeling tasks
    
11. I can upload datasets
    
12. I can define reward per task
    
13. I can configure validation rules (majority vote, thresholds)
    
14. I can monitor task progress
    
15. I can view label quality metrics
    
16. I can view contributor performance analytics
    
17. I can trigger payouts
    
18. I can deactivate low-quality contributors
    

---

### System-Level

19. The system validates labels automatically
    
20. The system updates dashboards in real time
    

---

## 3️⃣ Data

### Core Entities

**User**

- user_id
    
- role (admin / contributor)
    
- wallet_address
    
- total_earnings
    

**Task**

- task_id
    
- dataset_reference
    
- label_type
    
- reward_amount
    
- status
    

**Label**

- label_id
    
- task_id
    
- user_id
    
- value
    
- time_taken
    
- accepted_flag
    

**Payout**

- payout_id
    
- user_id
    
- amount
    
- transaction_reference
    
- timestamp
    

---

### Relationships

- One user → many labels
    
- One task → many labels
    
- Labels → aggregated into quality metrics
    
- Accepted labels → payouts
    

---

## 4️⃣ Nail the MVP

### Absolute Must-Haves

- User authentication
    
- Task creation
    
- Label submission
    
- Label validation
    
- Payout trigger
    
- Basic dashboards
    

### Explicitly Removed (Out of Scope)

- Reputation algorithms
    
- Auto-labeling with ML
    
- Advanced moderation
    
- DAO governance
    
- Custom smart contracts
    

📌 MVP goal: **End-to-end working loop**

---

## 5️⃣ Basic Wireframe (Conceptual)

### Screens

- Login / Register
    
- Task List
    
- Labeling Screen
    
- Earnings Dashboard
    
- Admin Analytics Dashboard
    

Paper sketches first → code later  
No pixel perfection in MVP.

---

## 6️⃣ Future Scope

### Planned Extensions

- ML-assisted pre-labeling
    
- Contributor reputation scores
    
- Advanced fraud detection
    
- Multi-chain payouts
    
- Dataset export for ML pipelines
    

### Trade-offs Made

- No custom smart contracts (simplicity)
    
- Devnet / testnet usage only
    
- Centralized validation logic for MVP
    

---

## 7️⃣ Specific Components

### Architecture (High-Level)

- Frontend → Backend API
    
- Backend → Database
    
- Backend → Blockchain RPC
    
- Backend → Metrics Aggregation
    
- Frontend → Visualization APIs
    

---

### Frontend

- Task interface
    
- Label submission
    
- Dashboards
    
- Wallet connect
    

---

### Backend

- Authentication
    
- Task management
    
- Label validation logic
    
- Metrics computation
    
- Payout trigger logic
    

---

### Database

- Stores users, tasks, labels, payouts
    
- Supports aggregation queries
    

---

### Core Technical Components

- REST APIs
    
- Metrics engine
    
- Visualization layer
    
- Containerized services
    

---

## 8️⃣ Stack

### Chosen Stack (Simple & Safe)

**Frontend**

- React
    
- Chart.js / Recharts
    

**Backend**

- FastAPI / Node.js
    
- REST architecture
    

**Database**

- PostgreSQL
    

**Blockchain Integration**

- Wallet adapters
    
- Existing token transfer APIs
    

**DevOps**

- Docker
    
- Docker Compose
    
- GitHub Actions (optional)
    

---

### Deployment Feasibility

- Local + cloud deployable
    
- No specialized infrastructure
    
- Single-command startup using Docker Compose
    

---

## 9️⃣ Overall Development Begins

### Create Skeleton

- `/frontend`
    
- `/backend`
    
- `/db`
    
- `/docker-compose.yml`
    
- Git version control
    

---

### Database & Models

- Define schema
    
- Create ORM models
    
- Seed basic data
    

---

### Backend Routes

- `/auth/*`
    
- `/tasks/*`
    
- `/labels/*`
    
- `/metrics/*`
    
- `/payouts/*`
    

---

### Frontend Interface

- Fetch tasks
    
- Submit labels
    
- Render charts
    
- Show earnings
    

---

## 🔟 Automated Deployment & Testing

### Testing Strategy

- Unit tests for validation logic
    
- API tests for endpoints
    
- Manual UI verification for MVP
    

### Deployment

- Docker build for frontend + backend
    
- Docker Compose for local orchestration
    
- CI pipeline for linting & builds
    

---

## ✅ Final Summary (What You’ve Actually Built)

Annotex is:

- A **full-stack data labeling platform**
    
- With **transparent analytics**
    
- **Crypto-based incentive payouts**
    
- **Containerized deployment**
    
- Clear MVP scope
    
- Strong academic justification
    

If you want next, I can:

- Convert this into a **lab report format**
    
- Create a **PPT-ready architecture explanation**
    
- Help you split this into **3-member responsibilities**
    
- Draft **evaluation rubric mapping**