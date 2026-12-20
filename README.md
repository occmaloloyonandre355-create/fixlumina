# FixLumina: Community Concern Reporting System

**Developer:** Andre Maloloy-on  
**Section:** BSIT-3D  
**Users:** Residents, Municipal Engineering Staff, and Admin  
**Project:** IT304 Final Project

> **Deployment note:** this version runs on **Vercel** (Node.js serverless API + PostgreSQL). See [DEPLOY.md](DEPLOY.md).
> The original PHP + MySQL version is kept in `legacy-php/`.

---

## 1. Problem Statement

Residents of Sta. Lumina experience problems such as broken streetlights, potholes, and clogged drainage.

Currently, residents report these problems through phone calls and social media. This creates several difficulties:

- Reports are scattered across different communication channels.
- Duplicate reports can occur.
- Municipal staff may have difficulty organizing and tracking concerns.
- Residents do not receive updates about their submitted reports.
- It is difficult to monitor how quickly reported concerns are resolved.

### Proposed Solution

FixLumina is a community concern reporting system that allows residents to submit concerns online, attach photos, and pin the location of the problem on a map.

The system will help municipal engineering staff organize, assign, monitor, and resolve reported concerns.

Residents will also be able to track the progress of their own reports.

---

## 2. General Objective

To develop a web-based community concern reporting system where residents can report local problems using a map and monitor their concerns until they are resolved.

---

## 3. Specific Objectives

The system aims to:

1. Allow residents to submit concerns with a category, photo, and map location.
2. Display open concerns on an interactive map.
3. Allow administrators to assign concerns to municipal engineering staff.
4. Allow assigned staff to update the status of concerns.
5. Notify residents whenever the status of their concerns changes.
6. Generate reports showing the number of concerns by category and the average resolution time.

---

## 4. System Users and Roles

### Resident
- Register and log in to the system.
- Submit community concerns.
- Attach photos to reports.
- Pin the location of concerns on a map.
- View only their own submitted reports.
- Track the status of their reports.

### Municipal Engineering Staff
- Log in to the system.
- View concerns assigned to them.
- Update the status of their assigned concerns.
- Mark concerns as received, in progress, or resolved.

### Administrator
- Log in to the system.
- Manage concern categories.
- Assign concerns to municipal engineering staff.
- Manage and monitor community concerns.
- View concern reports and average resolution times.

---

## 5. Main System Resources

The system will manage at least three main resources:

### 1. Concerns
Contains information about reported community problems.

Examples:
- Broken streetlight
- Pothole
- Clogged drainage

Information includes the report category, description, photo, map location, resident, assigned staff, and current status.

### 2. Categories
Contains the classifications of reported concerns.

Examples:
- Streetlight
- Road damage
- Drainage

The administrator is responsible for managing categories.

### 3. Status Updates
Contains the history of changes made to concern reports.

Examples:
- Received
- In Progress
- Resolved

Status updates allow residents and authorized staff to track the progress of reported concerns.

---

## 6. CRUD Operations

The system must support the four basic CRUD operations (Create, Read, Update, and Delete) for its three main resources.

### Concerns
- **Create:** Residents can submit new community concerns.
- **Read:** Residents can view their own concerns, staff can view assigned concerns, and admins can view all concerns.
- **Update:** Authorized staff and admins can update concern information and status.
- **Delete:** Admins can delete concern records.

### Categories
- **Create:** Admins can add new concern categories.
- **Read:** Authorized users can view available categories.
- **Update:** Admins can edit existing categories.
- **Delete:** Admins can remove categories when appropriate.

### Status Updates
- **Create:** Authorized staff can add status updates to assigned concerns.
- **Read:** Residents can view the status history of their own concerns, while staff and admins can view authorized records.
- **Update:** Admins can edit status update records.
- **Delete:** Admins can delete status update records.

All CRUD operations must be validated and authorized through the PHP API on the server.

## 7. System Rules and Requirements

### Account and Security Rules
- Users must log in to access protected system features.
- Passwords must be securely hashed.
- Every PHP API endpoint must check the user's role on the server.
- Database queries must use prepared statements.

### Concern Reporting Rules
- Residents can submit community concerns.
- Each concern must have a category and map location.
- Residents can only view their own reports.
- Municipal engineering staff can only update concerns assigned to them.
- Only administrators can assign concerns to staff.
- Only administrators can manage concern categories.

### Status Rules
The system will use the following concern statuses:

1. Received
2. In Progress
3. Resolved

Residents will be notified when the status of their concerns changes.

### Reporting Rules
- The system must display open concerns on a map.
- The system must generate reports by concern category.
- The system must calculate the average resolution time of concerns.

---

## 8. Core Modules

1. User Authentication and Role Management
2. Community Concern Reporting
3. Interactive Map of Open Concerns
4. Staff Assignment and Status Management
5. Resident Notifications
6. Concern Reports and Statistics

---

## 9. Technology Stack

| Technology | Purpose |
|---|---|
| React (Vite) | Frontend development |
| Node.js serverless functions (`api/`) | Backend and API (replaces PHP on Vercel) |
| PostgreSQL (Neon) | Database management (`database.sql`) |
| Vercel | Hosting for the frontend and the API |
| Leaflet | Interactive maps |
| OpenStreetMap | Map data |
| Git and GitHub | Version control and collaboration |

---

## 10. Development Schedule

| Task | Deadline |
|---|---|
| Problem and Requirements | November 11 |
| Database Development | November 18 |
| API Development | November 25 |
| Frontend Development | November 25 |
| Testing and Deployment | December 4 |

---

## 11. Expected Outcome

The expected outcome is a working community concern reporting system that improves how residents report local problems and how municipal staff organize, assign, monitor, and resolve them.

The system will provide better communication between residents and municipal staff through report tracking, status updates, interactive maps, and reporting features.