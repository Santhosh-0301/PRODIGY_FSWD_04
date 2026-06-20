# ChatFlow — Real-Time Chat Application

ChatFlow is a premium, real-time chat application featuring a sleek, glassmorphic UI, robust dark/light themes, and real-time bidirectional communication. It supports direct messaging, public chat rooms, typing indicators, read receipts, and file/image sharing.

## ✨ Features

- **Real-Time Messaging:** Powered by Socket.IO for instant delivery.
- **Dynamic UI:** A responsive 3-panel layout built with modern CSS custom properties.
- **WhatsApp-Style Layout:** Sender and receiver message bubbles are distinctly separated, with smooth pill designs and gradients.
- **Theming:** Full dark mode and light mode support built-in.
- **Media Support:** Upload and share files and images directly in the chat with a built-in lightbox viewer.
- **Stateless Authentication:** JWT-based user authentication.
- **Zero-Config Database:** Uses `sql.js` for pure-JavaScript SQLite database management. No native Node-gyp compilation required.

## 🛠️ Technology Stack

- **Frontend:** Vanilla HTML, CSS, JavaScript
- **Backend:** Node.js, Express.js
- **Real-Time Engine:** Socket.IO
- **Database:** `sql.js` (SQLite compiled to WebAssembly/JS)
- **Authentication:** `jsonwebtoken`, `bcryptjs`
- **File Uploads:** `multer`

## 🚀 Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Santhosh-0301/PRODIGY_FSWD_04.git
   cd PRODIGY_FSWD_04
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure Environment Variables:
   Create a `.env` file in the root directory:
   ```env
   PORT=3000
   JWT_SECRET=your_super_secret_key_here
   ```

4. Run the Seed Script (Optional):
   To generate dummy contacts and sample conversations:
   ```bash
   node seed.js
   ```

5. Start the Server:
   ```bash
   npm start
   ```
   *(Alternatively, run `node server/index.js`)*

6. Open the application:
   Navigate to `http://localhost:3000` in your web browser.

## 📁 Project Structure

- `/client` - Frontend static assets (HTML, CSS, JS).
- `/server` - Backend Node.js code, API routes, and Socket handlers.
- `/uploads` - Temporary directory where user-uploaded files are stored.
- `chat.db` - Auto-generated SQLite database file (ignored by Git).
- `seed.js` - Utility script for wiping and populating the database.

## 🎨 Design Philosophy

ChatFlow was heavily inspired by the desire for a "human-built," rich aesthetic. It avoids standard Tailwind templates in favor of meticulously hand-crafted CSS variables, micro-animations, and dynamic shadow techniques to create a truly premium experience.
