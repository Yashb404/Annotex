# Annotex: A Transparent and Incentive-Driven Data Labeling Platform

**Annotex** is a full-stack data labeling platform designed to address the opacity and compensation issues in traditional crowdsourcing. It integrates automated validation, real-time analytics, and blockchain-based incentives to create a trustworthy ecosystem for high-quality machine learning data.

---

##  Project Overview

High-quality labeled data is essential for modern machine learning systems. Existing platforms often suffer from opacity in quality assessment, delayed compensation, and limited performance visibility. 

Annotex solves these challenges by allowing contributors to perform labeling tasks while transparently tracking completion rates, quality metrics, and earnings. Administrators can upload datasets, configure validation rules, monitor quality through dashboards, and manage crypto-based payouts.

##  Key Features

### For Contributors
* **Task Discovery:** Browse available tasks with detailed descriptions and transparent reward information.
* **Real-time Analytics:** Track personal performance metrics, including accuracy rates and productivity trends.
* **Immediate Feedback:** Receive instant updates on label acceptance status.
* **Secure Payouts:** Connect crypto wallets (e.g., MetaMask) for secure, verifiable earnings.

### For Administrators
* **Dataset Management:** Upload datasets in various formats (CSV, JSON, Images) and define labeling parameters.
* **Automated Validation:** Implement majority voting with configurable acceptance thresholds and consensus rules.
* **Quality Monitoring:** Visualize inter-annotator agreement and overall dataset reliability.
* **Batch Payments:** Execute bulk payouts via blockchain transactions to ensure timely compensation.

---

##  Technology Stack

The platform follows a modular three-tier architecture (Presentation, Application, Data).

| Component | Technology | Description |
| :--- | :--- | :--- |
| **Frontend** | React.js | Component-based UI with Chart.js/Recharts for analytics. |
| **Backend** | FastAPI / Node.js | RESTful API with stateless authentication. |
| **Database** | PostgreSQL | Relational storage ensuring ACID compliance and data integrity. |
| **Blockchain** | Web3.js / Ethers.js | Wallet integration and transaction verification on testnets. |
| **DevOps** | Docker | Containerized deployment via Docker Compose. |
| **Auth** | JWT / Bcrypt | Secure session management and password hashing. |

---

##  Core Workflow

1.  **Task Creation:** Admins upload data and set validation rules/rewards.
2.  **Label Submission:** Contributors complete assignments via task-specific interfaces.
3.  **Validation Engine:** Submissions are processed using majority voting algorithms.
4.  **Metric Updates:** Accepted labels automatically update quality scores.
5.  **Payout Processing:** Rewards are calculated and transferred via blockchain.

---

##  Database Schema

The system uses a normalized PostgreSQL schema designed for integrity and efficient querying:

* **Users:** Authentication credentials, roles, wallet addresses, and earnings.
* **Tasks:** Dataset references, label types, validation configurations, and status.
* **Labels:** Submission values, timestamps, and validation/acceptance flags.
* **Payouts:** Transaction hashes, amounts, and completion status.
* **Metrics:** Aggregated performance data for dashboards.

---

##  Installation & Setup

This project uses Docker for consistent environments.

### Prerequisites
* Docker & Docker Compose
* Node.js (for local frontend development)
* Python 3.x (for local backend development)

### Quick Start

1.  **Clone the Repository**
    ```bash
    git clone [https://github.com/your-username/annotex.git](https://github.com/your-username/annotex.git)
    cd annotex
    ```

2.  **Configure Environment Variables**
    Create a `.env` file in the root directory:
    ```env
    DB_HOST=db
    DB_USER=postgres
    DB_PASS=yourpassword
    JWT_SECRET=your_jwt_secret
    BLOCKCHAIN_PROVIDER_URL=your_testnet_url
    ```

3.  **Run with Docker Compose**
    ```bash
    docker-compose up --build
    ```
    *This command starts the Frontend, Backend, and Database containers.*

---

* **ML-Assisted Pre-labeling:** Integration of models to suggest labels and speed up workflow.
* **Reputation System:** Advanced contributor scoring to identify high-value
