# How Gibiverse Works

A plain-English guide for anyone who wants to understand what Gibiverse does and how its pieces fit together — no coding background required. For exact definitions of bolded product terms, see the [Domain Glossary](../GLOSSARY.md).

## What Gibiverse Is

Gibiverse is a shared study library and Q&A board built for university students. Everything on the site is organized around a simple hierarchy:

**University → Department → Course → Course Materials & Q&A**

- **Anyone can browse and search** courses, study files, questions, and answers without signing up.
- **Signed-in Students** can upload **Course Materials**, ask **Questions**, post **Answers**, mark an **Accepted Answer** on their own question, and edit or delete what they wrote.
- **No clutter or social noise:** There are no public user profiles, likes, upvotes, followers, or ads.

## The Big Picture

Gibiverse is made of five small parts that work together:

```mermaid
flowchart LR
    People["Visitors & Students"] --> Web["Website\n(what you see)"]
    Web --> API["API Server\n(rules & permissions)"]
    API --> DB["Database\n(courses, Q&A, accounts)"]
    API --> Storage["Private File Vault\n(PDFs, DOCX, PPTX, images)"]
    API --> Email["Email Service\n(verification & resets)"]
    People -. "Upload & preview\nwith a short-lived pass" .-> Storage
```

- **Website:** The pages students use to browse, search, read, upload, and manage their account.
- **API Server:** The gatekeeper. It checks who is signed in, enforces rules (like "only the author can edit this"), and coordinates the other services.
- **Database:** Stores structured information — universities, departments, courses, file titles, questions, answers, and account details.
- **Private File Vault:** Stores the actual uploaded documents and question images privately. Nobody gets a permanent public link; the API hands out short-lived passes for uploads, previews, and downloads.
- **Email Service:** Sends sign-up verification links, password-reset links, and account-deletion confirmations.

## How Key Flows Work

### 1. Sharing a Course Material

Instead of pushing big files through the API server, Gibiverse hands the student's browser a temporary upload pass to put the file straight into the private vault.

```mermaid
sequenceDiagram
    participant S as Student
    participant API as API Server
    participant V as Private File Vault
    participant DB as Database

    S->>API: Pick University & Course, fill in details, request upload pass
    API-->>S: Short-lived upload pass
    S->>V: Upload PDF / DOCX / PPTX directly (up to 50 MB)
    S->>API: "Upload finished — please save it"
    API->>V: Check file exists, size matches, and file type is genuine
    API->>DB: Save Course Material record
    API-->>S: Ready to view, preview, or download
```

- Accepted formats are **PDF**, **Word (`.docx`)**, and **PowerPoint (`.pptx`)** up to **50 MB**.
- PDFs and Word documents can be previewed right in the browser (very large Word files ask before opening automatically). PowerPoint files are download-only.
- If a student abandons an upload halfway through, the temporary file is automatically cleaned up after 24 hours.

### 2. Asking and Answering a Question

Questions and answers support formatted text, math equations, and up to **4 images** each (for example, a photo of a problem or a diagram).

```mermaid
flowchart TD
    Ask["Student writes a Question\n(text, math, up to 4 images)"] --> Published["Published under a Course"]
    Published --> Answer["Other Students post Answers"]
    Answer --> Accept{"Question author picks\nbest Answer"}
    Accept --> Badge["Marked as Accepted Answer\n(at most one per Question)"]
    Published --> Edit["Authors can edit or delete\ntheir own posts"]
```

- Only the author of a Question can delete it, and **only if it has no Answers yet** — so helpful answers from other students aren't lost.
- Authors can edit their own Questions, Answers, and Course Material details. Edited items show an `"Edited <date>"` label.
- Answers are a flat list (no nested comment threads) so discussions stay easy to scan.

### 3. Sign-Up, Sign-In, and Account Deletion

Students can sign up with an email and password (they verify their email before signing in) or with **Google**. They can manage their own contributions and account settings in their private dashboard.

```mermaid
flowchart LR
    SignUp["Sign up\n(email or Google)"] --> Verify["Email verified"]
    Verify --> Active["Active Account\n(can upload, ask, answer)"]
    Active --> Delete["Delete Account\n(confirmed by password or email)"]
    Delete --> Anon["Account removed;\nposts stay as 'Deleted User'"]
```

- Deleting an account permanently removes the person's login and personal details.
- Their shared study materials, questions, and answers **stay available** to help future students, attributed to `"Deleted User"`.
- Once anonymized, those items can no longer be edited or deleted by anyone.

## What Gibiverse Intentionally Does Not Build

To keep the platform simple, reliable, and free to operate, these features are intentionally left out:

- **No social or engagement mechanics:** No upvotes/downvotes, likes, views, bookmarks, download counts, followers, direct messages, or public user profiles.
- **No AI features:** No AI summaries, semantic search, or chatbot Q&A.
- **No user-created universities or courses:** The academic directory is curated and seeded so course lists stay clean.
- **No moderation queue or admin dashboard** yet — those will be designed separately if needed.
- **No notifications** when someone answers a question or accepts an answer.
- **No revision history or soft-delete trash bin:** Deleting a post removes it permanently; only the latest edit date is shown.

## Where to Go Next

- Want exact definitions of project terms? Read the [Domain Glossary](../GLOSSARY.md).
- Want to know what is in and out of scope in detail? Read [Project Overview](project-overview.md).
- Want the technical blueprint? Read [Architecture](architecture.md).
