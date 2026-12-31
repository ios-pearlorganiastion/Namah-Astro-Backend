# Main Website (`namahastro.com`) — Blog URL, Header/Footer & SEO Guide

## 1. Overview
The backend now serves complete SEO-ready blog pages with:
- **Blog listing page:** `GET /blog` (3-column responsive card grid with featured images, category badges, dates, excerpts, and `Read More »`).
- **Blog detail page:** `GET /blog/:slug` (full Open Graph `article`, Twitter/X card, canonical URL, `BlogPosting` JSON-LD schema, dark cosmic header & footer, and rich-text Key Takeaways).
- **Legacy redirect:** `GET /article/blog/:slug` automatically returns a **`301` redirect** to `https://namahastro.com/blog/:slug`.

---

## 2. Step-by-Step Website Changes

### Step 1: Add Homepage Meta Tags & Organization Schema
Paste the following into the main website's `index.html` `<head>` section (**replace `{{PIN code}}` with the real Mehrauli, New Delhi PIN code**):

```html
<title>Vedic Astrology Consultation & Kundli Reading | Namahastro</title>
<meta name="description" content="Book a Vedic astrology consultation with Namahastro. Get horoscope guidance on career, marriage, health, finances and gemstones. Schedule your session.">
<link rel="canonical" href="https://namahastro.com/">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="author" content="Namahastro">

<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">

<meta property="og:type" content="website">
<meta property="og:site_name" content="Namahastro">
<meta property="og:title" content="Vedic Astrology Consultation & Kundli Reading | Namahastro">
<meta property="og:description" content="Book a Vedic astrology consultation. Horoscope guidance on career, marriage, health, finances and gemstones.">
<meta property="og:url" content="https://namahastro.com/">
<meta property="og:image" content="https://namahastro.com/assets/logo-DLGCw1KS.png">
<meta property="og:image:alt" content="Namahastro Vedic astrology consultation">
<meta property="og:locale" content="en_IN">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Vedic Astrology Consultation & Kundli Reading | Namahastro">
<meta name="twitter:description" content="Book a Vedic astrology consultation. Horoscope guidance on career, marriage, health, finances and gemstones.">
<meta name="twitter:image" content="https://namahastro.com/assets/logo-DLGCw1KS.png">
<meta name="twitter:image:alt" content="Namahastro Vedic astrology consultation">

<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://namahastro.com/#organization",
      "name": "Namahastro",
      "url": "https://namahastro.com/",
      "logo": {
        "@type": "ImageObject",
        "@id": "https://namahastro.com/#logo",
        "url": "https://namahastro.com/assets/logo-DLGCw1KS.png",
        "contentUrl": "https://namahastro.com/assets/logo-DLGCw1KS.png",
        "caption": "Namahastro logo"
      },
      "image": { "@id": "https://namahastro.com/#logo" },
      "email": "admin@namahastro.com",
      "telephone": "+91-9520401700",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "705, D36, A Lohiya Apartment, Building No.3, Mehrauli",
        "addressLocality": "New Delhi",
        "addressRegion": "Delhi",
        "postalCode": "{{PIN code}}",
        "addressCountry": "IN"
      },
      "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "customer support",
        "telephone": "+91-9520401700",
        "email": "admin@namahastro.com",
        "areaServed": "IN",
        "availableLanguage": ["English", "Hindi"]
      },
      "sameAs": [
        "https://www.instagram.com/namah_astro/",
        "https://www.facebook.com/profile.php?id=61592937699725"
      ]
    },
    {
      "@type": "WebSite",
      "@id": "https://namahastro.com/#website",
      "url": "https://namahastro.com/",
      "name": "Namahastro",
      "author": { "@id": "https://namahastro.com/#organization" },
      "publisher": { "@id": "https://namahastro.com/#organization" },
      "inLanguage": "en"
    }
  ]
}
</script>
```

### Step 2: Proxy / Rewrite `/blog` and `/blog/*` to Backend
Route blog traffic from `namahastro.com` to the backend so visitors and Google see clean URLs:
- `https://namahastro.com/blog` → `https://api.namahastro.com/blog`
- `https://namahastro.com/blog/*` → `https://api.namahastro.com/blog/*`

#### Example: Vercel (`vercel.json`)
```json
{
  "rewrites": [
    { "source": "/blog", "destination": "https://api.namahastro.com/blog" },
    { "source": "/blog/:slug*", "destination": "https://api.namahastro.com/blog/:slug*" }
  ]
}
```

#### Example: Nginx
```nginx
location /blog {
    proxy_pass https://api.namahastro.com;
    proxy_set_header Host api.namahastro.com;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Step 3: Update Links & Confirm Header/Footer Paths
1. Add a **Blog** link in the main website navbar & footer pointing to `/blog`.
2. Replace any hardcoded `https://api.namahastro.com/article/blog/...` links with `https://namahastro.com/blog/...`.
3. Confirm these routes/anchors exist on `namahastro.com` (let backend know if any URL differs):
   - Header: `/#services`, `/#astrologers`, `/#how-it-works`, `/#pricing`, `/#faq`, `/blog`, `/#download`, `/become-astrologer`
   - Footer: `/about`, `/contact`, `/privacy-policy`, `/terms-and-conditions`, `/refund-policy`, `/cookie-policy`, `/child-safety-policy`

---

## 3. Verification Checklist (Postman)
1. Import `website_blog_seo_postman_collection.json`.
2. Run **Get Blog Listing HTML** (`GET /blog`) — verify `200 OK`, 3-column grid, dark header/footer, and `Blog` schema.
3. Run **Get Blog Detail HTML** (`GET /blog/:slug`) — verify `200 OK`, canonical URL, Open Graph `article` tags, Twitter card, and `BlogPosting` JSON-LD schema.
4. Run **Legacy Redirect Check** (`GET /article/blog/:slug` with redirects off) — verify `301` redirect to `https://namahastro.com/blog/:slug`.
5. Run **Get Articles JSON API** (`GET /api/article/list`) if building custom widgets on the homepage.
