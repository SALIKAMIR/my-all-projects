# PRORETAIL — Local React Storefront Demo

A local-first React + Vite recreation of the supplied PRORETAIL storefront UI.

## Included features

- Home page and seven product categories
- Generated catalogue with 1,001 demo product records (143 per category)
- Product cards and product detail page
- Search suggestions and search results
- Category, maximum-price and minimum-rating filters
- Sorting and pagination
- Wishlist toggle on product cards
- Shopping cart drawer with quantity controls and totals
- Two-step demonstration checkout
- Responsive Tailwind CSS layout

## Requirements

- Windows 10/11
- Node.js 20.19+ or 22.12+ (Node.js 24 recommended; this project uses Vite 8)
- VS Code
- Internet connection for the first `npm install` and for remote Unsplash product images

## Run on Windows (PowerShell terminal in VS Code)

1. Extract the `PRORETAIL-LOCAL.zip` folder somewhere convenient, for example:
   `C:\Users\YOUR-WINDOWS-USER\Projects\PRORETAIL-LOCAL`
2. Open VS Code.
3. Select **File → Open Folder...** and choose the extracted `PRORETAIL-LOCAL` folder.
4. Open **Terminal → New Terminal** and run:

```powershell
node --version
npm --version
npm install
npm run dev
```

5. Vite will print a local address. Open this address in your browser:
   `http://127.0.0.1:5173/`

To stop the local server, focus the terminal and press `Ctrl + C`.

**One-click alternative:** double-click `START-PRORETAIL.bat`. On first launch it runs `npm install` automatically, then starts the local development server. Keep its terminal window open while using the site.

## Create a production build

```powershell
npm run build
```

The deployable static site is written to the `dist` folder. To preview that build locally:

```powershell
npm run preview
```

## Important demo-data notes

This is currently a **front-end prototype**, not a live ecommerce store.

- Product names, brands, prices, ratings, review counts, discounts and specifications are generated sample data. They are not verified listings, actual customer reviews or manufacturer certifications.
- The 1,001 generated records are held in browser memory. The cart and wishlist are not saved to a database and reset when the page is reloaded.
- Product photography is loaded from remote Unsplash image URLs, so images require an internet connection.
- Checkout is only a visual interaction demo. It does not send personal information, process UPI/card payments, create a real order or connect to a delivery provider.
- The business name, delivery promise, warranty text, privacy/terms links and footer details are placeholders and must be verified/replaced before any public launch.

## Main files

```text
PRORETAIL-LOCAL/
├── index.html
├── package.json
├── package-lock.json       # created by npm install
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── .gitignore
├── START-PRORETAIL.bat
└── src/
    ├── App.jsx             # storefront UI and interactions
    ├── index.css           # Tailwind directives and global styles
    └── main.jsx            # React entry point
```

## Where to make changes later

- UI, pages and behaviour: `src/App.jsx`
- Global styling: `src/index.css`
- Dependencies and commands: `package.json`
- Browser title and metadata: `index.html`
