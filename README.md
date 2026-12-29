# DeskMate: AI Support Agent

## Run
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. `npm start`, then open http://localhost:3000

Without `ANTHROPIC_API_KEY` it runs in demo mode (keyword answers). Add a key for AI answers.
Edit `data/knowledge.json` to use your own FAQs.

## Push to GitHub
Create an empty repository on GitHub, then in this folder:

    git init
    git add .
    git commit -m "DeskMate first version"
    git branch -M main
    git remote add origin https://github.com/YOUR-NAME/deskmate.git
    git push -u origin main

GitHub Pages cannot run the server. Deploy to a Node host such as Render.

## Features
Sign up and log in, 8 business sectors, settings with editable FAQs, per-business chat link, ticket dashboard.
Sessions end when the server restarts.

## Before real customers
Use a database, HTTPS, password reset, email verification and a privacy notice.
