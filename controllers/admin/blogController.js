const Article = require("../../models/Articles/Article");

const SITE_URL = (process.env.PUBLIC_WEB_URL || "https://namahastro.com").replace(/\/+$/, "");
const SITE_LOGO_URL = `${SITE_URL}/assets/logo-DLGCw1KS.png`;
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.jpg`;
const FACEBOOK_PUBLISHER = "https://www.facebook.com/profile.php?id=61592937699725";
const INSTAGRAM_URL = "https://www.instagram.com/namah_astro/";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const safeJsonLd = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");

const slugify = (value) =>
  String(value || "namahastro")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "namahastro";

const stripHtml = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const truncate = (value, max) => {
  const text = stripHtml(value);
  return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text;
};

const sanitizeRichHtml = (html) =>
  String(html || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");

const SHARED_CHROME_STYLES = `
  /* Dark Cosmic Header matching namahastro.com */
  .site-header {
    width: 100%;
    background: linear-gradient(135deg, #0b0720 0%, #160d33 55%, #1d103d 100%);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    position: sticky;
    top: 0;
    z-index: 50;
  }

  .site-header-inner {
    max-width: 1320px;
    width: 100%;
    margin: 0 auto;
    padding: 14px 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }

  .site-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: #ffffff;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    flex-shrink: 0;
  }

  .site-brand-mark {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: contain;
    background: rgba(232, 185, 74, 0.14);
    border: 1px solid rgba(232, 185, 74, 0.35);
    padding: 3px;
  }

  .site-nav {
    display: flex;
    align-items: center;
    gap: 22px;
    flex-wrap: wrap;
  }

  .site-nav a {
    color: rgba(255, 255, 255, 0.85);
    text-decoration: none;
    font-size: 14px;
    font-weight: 500;
    transition: color 0.15s ease;
  }

  .site-nav a:hover,
  .site-nav a.active {
    color: #e8b94a;
  }

  .site-cta-group {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  .btn-nav-primary,
  .btn-nav-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-decoration: none;
    font-size: 13px;
    font-weight: 700;
    padding: 9px 16px;
    border-radius: 999px;
    white-space: nowrap;
    transition: transform 0.15s ease, opacity 0.15s ease;
  }

  .btn-nav-primary {
    background: linear-gradient(135deg, #6d28d9 0%, #9333ea 100%);
    color: #ffffff;
  }

  .btn-nav-secondary {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.22);
    color: #ffffff;
  }

  .btn-nav-primary:hover,
  .btn-nav-secondary:hover {
    opacity: 0.92;
    transform: translateY(-1px);
  }

  /* Dark Cosmic Footer matching namahastro.com */
  .site-footer {
    width: 100%;
    background: linear-gradient(180deg, #0b0720 0%, #070416 100%);
    color: rgba(255, 255, 255, 0.78);
    margin-top: 72px;
    padding: 52px 28px 28px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .site-footer-inner {
    max-width: 1320px;
    width: 100%;
    margin: 0 auto;
  }

  .site-footer-grid {
    display: grid;
    grid-template-columns: 1.5fr 1fr 1fr 1fr 1.2fr;
    gap: 32px;
    margin-bottom: 36px;
  }

  .site-footer-desc {
    font-size: 13.5px;
    line-height: 1.65;
    color: rgba(255, 255, 255, 0.65);
    margin: 14px 0 18px;
    max-width: 280px;
  }

  .site-social {
    display: flex;
    gap: 10px;
  }

  .site-social a {
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
  }

  .site-social a:hover {
    background: #e8b94a;
    color: #0b0720;
  }

  .site-footer-col h4 {
    color: #ffffff;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin-bottom: 14px;
  }

  .site-footer-col ul {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .site-footer-col a,
  .site-footer-col li {
    color: rgba(255, 255, 255, 0.68);
    text-decoration: none;
    font-size: 13.5px;
    line-height: 1.5;
  }

  .site-footer-col a:hover {
    color: #e8b94a;
  }

  .site-footer-bottom {
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    padding-top: 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.55);
  }

  @media (max-width: 1024px) {
    .site-footer-grid {
      grid-template-columns: repeat(2, 1fr);
    }
    .site-nav {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .site-header-inner {
      padding: 12px 16px;
    }
    .btn-nav-secondary {
      display: none;
    }
    .site-footer {
      padding: 40px 20px 24px;
    }
    .site-footer-grid {
      grid-template-columns: 1fr;
      gap: 24px;
    }
    .site-footer-bottom {
      flex-direction: column;
      text-align: center;
    }
  }
`;

const renderHeader = (active = "blog") => `
  <header class="site-header">
    <div class="site-header-inner">
      <a href="${SITE_URL}/" class="site-brand" aria-label="Namah-Astro Home">
        <img src="${SITE_LOGO_URL}" alt="Namah-Astro" class="site-brand-mark" />
        <span>Namah-Astro</span>
      </a>
      <nav class="site-nav" aria-label="Main navigation">
        <a href="${SITE_URL}/#services">Services</a>
        <a href="${SITE_URL}/#astrologers">Astrologers</a>
        <a href="${SITE_URL}/#how-it-works">How It Works</a>
        <a href="${SITE_URL}/#pricing">Pricing</a>
        <a href="${SITE_URL}/#faq">FAQ</a>
        <a href="${SITE_URL}/blog" class="${active === "blog" ? "active" : ""}">Blog</a>
      </nav>
      <div class="site-cta-group">
        <a href="${SITE_URL}/#download" class="btn-nav-primary">Get App</a>
        <a href="${SITE_URL}/become-astrologer" class="btn-nav-secondary">Become an Astrologer</a>
      </div>
    </div>
  </header>
`;

const renderFooter = () => `
  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="site-footer-grid">
        <div>
          <a href="${SITE_URL}/" class="site-brand">
            <img src="${SITE_LOGO_URL}" alt="Namah-Astro" class="site-brand-mark" />
            <span>Namah-Astro</span>
          </a>
          <p class="site-footer-desc">
            India's most trusted platform to connect with verified astrologers for live call &amp; chat consultations.
          </p>
          <div class="site-social">
            <a href="${INSTAGRAM_URL}" target="_blank" rel="noopener" aria-label="Instagram">IG</a>
            <a href="${FACEBOOK_PUBLISHER}" target="_blank" rel="noopener" aria-label="Facebook">FB</a>
          </div>
        </div>
        <div class="site-footer-col">
          <h4>Company</h4>
          <ul>
            <li><a href="${SITE_URL}/about">About</a></li>
            <li><a href="${SITE_URL}/contact">Contact</a></li>
            <li><a href="${SITE_URL}/blog">Blog</a></li>
          </ul>
        </div>
        <div class="site-footer-col">
          <h4>Legal</h4>
          <ul>
            <li><a href="${SITE_URL}/privacy-policy">Privacy Policy</a></li>
            <li><a href="${SITE_URL}/terms-and-conditions">Terms &amp; Conditions</a></li>
            <li><a href="${SITE_URL}/refund-policy">Refund Policy</a></li>
            <li><a href="${SITE_URL}/cookie-policy">Cookie Policy</a></li>
            <li><a href="${SITE_URL}/child-safety-policy">Child Safety Policy</a></li>
          </ul>
        </div>
        <div class="site-footer-col">
          <h4>Services</h4>
          <ul>
            <li><a href="${SITE_URL}/#services">Kundli</a></li>
            <li><a href="${SITE_URL}/#services">Match Making</a></li>
            <li><a href="${SITE_URL}/#astrologers">Talk to Astrologer</a></li>
            <li><a href="${SITE_URL}/#services">Numerology</a></li>
          </ul>
        </div>
        <div class="site-footer-col">
          <h4>Contact</h4>
          <ul>
            <li><a href="mailto:admin@namahastro.com">admin@namahastro.com</a></li>
            <li><a href="tel:+919520401700">+91 9520401700</a></li>
            <li>705, D36, A Lohiya Apartment, Building No.3, Mehrauli, New Delhi</li>
          </ul>
        </div>
      </div>
      <div class="site-footer-bottom">
        <p>© ${new Date().getFullYear()} Namah-Astro. All rights reserved.</p>
        <p>Made with ✨ for seekers across India</p>
      </div>
    </div>
  </footer>
`;

exports.renderBlogListPage = async (req, res) => {
  try {
    const articles = await Article.find({ isPublished: true })
      .sort({ publishedDate: -1, createdAt: -1 })
      .select("title slug summary thumbnail bannerImage category readTime publishedDate author")
      .lean();

    const canonicalUrl = `${SITE_URL}/blog/`;
    const listSchema = {
      "@context": "https://schema.org",
      "@type": "Blog",
      "@id": `${canonicalUrl}#blog`,
      url: canonicalUrl,
      name: "Namahastro Blog",
      description: "Vedic astrology articles, horoscope insights, kundli guidance, and spiritual remedies from Namahastro.",
      inLanguage: "en",
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Namahastro",
        url: `${SITE_URL}/`,
        logo: { "@type": "ImageObject", url: SITE_LOGO_URL }
      }
    };

    const cardsHtml = articles.length
      ? articles
          .map((item) => {
            const img = item.thumbnail || item.bannerImage || DEFAULT_OG_IMAGE;
            const dateStr = item.publishedDate
              ? new Date(item.publishedDate).toLocaleDateString("en-IN", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })
              : "";
            const excerpt = truncate(item.summary || "", 125);
            return `
              <article class="blog-card">
                <a href="${SITE_URL}/blog/${escapeHtml(item.slug)}" class="blog-card-media">
                  <img src="${escapeHtml(img)}" alt="${escapeHtml(item.title)}" loading="lazy" />
                  ${item.category ? `<span class="blog-card-badge">${escapeHtml(item.category)}</span>` : ""}
                </a>
                <div class="blog-card-body">
                  <h2 class="blog-card-title">
                    <a href="${SITE_URL}/blog/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a>
                  </h2>
                  <p class="blog-card-meta">
                    ${dateStr ? `<span>${escapeHtml(dateStr)}</span>` : ""}
                    ${item.readTime ? `<span>• ${escapeHtml(item.readTime)}</span>` : ""}
                  </p>
                  ${excerpt ? `<p class="blog-card-excerpt">${escapeHtml(excerpt)}</p>` : ""}
                  <a href="${SITE_URL}/blog/${escapeHtml(item.slug)}" class="blog-card-link">Read More &raquo;</a>
                </div>
              </article>
            `;
          })
          .join("")
      : `<p class="empty-state">No published blog posts yet. Check back soon!</p>`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vedic Astrology Blog &amp; Horoscope Guides | Namahastro</title>
  <meta name="description" content="Explore Vedic astrology articles, kundli guides, planetary transits, and spiritual remedies curated by Namahastro experts.">
  <link rel="canonical" href="${canonicalUrl}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <meta name="author" content="Namahastro">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Namahastro">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="Vedic Astrology Blog &amp; Horoscope Guides | Namahastro">
  <meta property="og:description" content="Explore Vedic astrology articles, kundli guides, planetary transits, and spiritual remedies curated by Namahastro experts.">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${SITE_LOGO_URL}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Vedic Astrology Blog &amp; Horoscope Guides | Namahastro">
  <meta name="twitter:description" content="Explore Vedic astrology articles, kundli guides, planetary transits, and spiritual remedies.">
  <meta name="twitter:image" content="${SITE_LOGO_URL}">
  <script type="application/ld+json">${safeJsonLd(listSchema)}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8fafc;
      color: #1e293b;
      line-height: 1.6;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    ${SHARED_CHROME_STYLES}
    .blog-hero {
      background: linear-gradient(135deg, #160d33 0%, #2d1b69 100%);
      color: #ffffff;
      text-align: center;
      padding: 52px 24px;
    }
    .blog-hero h1 {
      font-size: 38px;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin-bottom: 10px;
    }
    .blog-hero p {
      color: rgba(255, 255, 255, 0.8);
      font-size: 16px;
      max-width: 620px;
      margin: 0 auto;
    }
    .listing-container {
      max-width: 1260px;
      width: 100%;
      margin: 44px auto;
      padding: 0 24px;
      flex: 1;
    }
    .blog-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 28px;
    }
    .blog-card {
      background: #ffffff;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);
      display: flex;
      flex-direction: column;
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }
    .blog-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 10px 26px rgba(15, 23, 42, 0.09);
    }
    .blog-card-media {
      position: relative;
      display: block;
      aspect-ratio: 16 / 10;
      background: #eef2ff;
      overflow: hidden;
    }
    .blog-card-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .blog-card-badge {
      position: absolute;
      top: 12px;
      left: 12px;
      background: rgba(11, 7, 32, 0.82);
      color: #e8b94a;
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 4px 10px;
      border-radius: 999px;
    }
    .blog-card-body {
      padding: 20px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .blog-card-title {
      font-size: 18px;
      font-weight: 700;
      line-height: 1.4;
      margin-bottom: 8px;
    }
    .blog-card-title a {
      color: #0f172a;
      text-decoration: none;
    }
    .blog-card-title a:hover {
      color: #6d28d9;
    }
    .blog-card-meta {
      font-size: 12.5px;
      color: #64748b;
      margin-bottom: 10px;
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .blog-card-excerpt {
      font-size: 14px;
      color: #475569;
      line-height: 1.6;
      margin-bottom: 16px;
      flex: 1;
    }
    .blog-card-link {
      color: #b48a14;
      font-size: 13.5px;
      font-weight: 700;
      text-decoration: none;
      margin-top: auto;
    }
    .blog-card-link:hover {
      color: #6d28d9;
    }
    .empty-state {
      grid-column: 1 / -1;
      text-align: center;
      padding: 60px 20px;
      color: #64748b;
      font-size: 16px;
    }
    @media (max-width: 992px) {
      .blog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
    }
    @media (max-width: 640px) {
      .blog-hero h1 { font-size: 28px; }
      .blog-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  ${renderHeader("blog")}
  <section class="blog-hero">
    <h1>Blog</h1>
    <p>Insights on Vedic astrology, kundli readings, planetary transits, and timeless spiritual wisdom.</p>
  </section>
  <main class="listing-container">
    <div class="blog-grid">
      ${cardsHtml}
    </div>
  </main>
  ${renderFooter()}
</body>
</html>`;

    return res.status(200).send(html);
  } catch (error) {
    console.error("Blog List Render Error:", error.message);
    return res.status(500).send("<h1>Unable to load blog posts right now.</h1>");
  }
};

exports.renderBlogPage = async (req, res) => {
  try {
    const { slug } = req.params;

    // 301 redirect legacy /article/blog/:slug URLs to clean /blog/:slug
    if (req.baseUrl === "/article") {
      return res.redirect(301, `${SITE_URL}/blog/${encodeURIComponent(slug)}`);
    }

    const article = await Article.findOne({
      slug: slug,
      isPublished: true,
    }).lean();

    if (!article) {
      return res.status(404).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Blog Not Found | Namahastro</title>
  <meta name="robots" content="noindex, follow">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fafafa; color: #1a1a1a; }
    ${SHARED_CHROME_STYLES}
    .nf { text-align: center; padding: 90px 24px; }
    .nf h1 { font-size: 32px; margin-bottom: 12px; }
    .nf p { color: #475569; margin-bottom: 24px; }
    .nf a { color: #6d28d9; font-weight: 700; text-decoration: none; }
  </style>
</head>
<body>
  ${renderHeader("blog")}
  <main class="nf">
    <h1>Blog Not Found</h1>
    <p>No published article found for slug: <strong>${escapeHtml(slug)}</strong></p>
    <a href="${SITE_URL}/blog">&larr; Browse all blog posts</a>
  </main>
  ${renderFooter()}
</body>
</html>`);
    }

    const recentBlogs = await Article.find({
      isPublished: true,
      slug: { $ne: slug },
    })
      .sort({ publishedDate: -1, createdAt: -1 })
      .limit(6)
      .select("title slug thumbnail bannerImage category readTime publishedDate")
      .lean();

    const canonicalUrl = `${SITE_URL}/blog/${article.slug}/`;
    const metaTitle = `${article.metaTitle || article.title || "Blog"} | Namahastro`;
    const metaDescription = truncate(article.metaDescription || article.summary || "", 155);
    const ogTitle = article.ogTitle || article.title || "Namahastro";
    const ogDescription = truncate(article.ogDescription || metaDescription, 200);
    const featuredImage = article.bannerImage || article.thumbnail || DEFAULT_OG_IMAGE;
    const featuredImageAlt = article.featuredImageAlt || article.title || "Namahastro";
    const authorName = article.author?.name || "Namahastro";
    const authorSlug = slugify(authorName);
    const publishedIso = article.publishedDate
      ? new Date(article.publishedDate).toISOString()
      : new Date(article.createdAt || Date.now()).toISOString();
    const modifiedIso = new Date(article.updatedAt || article.publishedDate || Date.now()).toISOString();
    const tags = Array.isArray(article.tags) ? article.tags.filter(Boolean) : [];

    const blogPostingSchema = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      "@id": `${canonicalUrl}#article`,
      mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
      headline: truncate(article.title || "", 110),
      description: metaDescription,
      image: [featuredImage],
      datePublished: publishedIso,
      dateModified: modifiedIso,
      articleSection: article.category || "Astrology",
      keywords: tags.join(", "),
      inLanguage: "en",
      author: {
        "@type": "Person",
        name: authorName,
        url: `${SITE_URL}/author/${authorSlug}/`,
      },
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Namahastro",
        url: `${SITE_URL}/`,
        logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.png` },
        sameAs: [INSTAGRAM_URL, FACEBOOK_PUBLISHER],
      },
    };

    const keyTakeawaysHtml = article.keyTakeawaysHtml && article.keyTakeawaysHtml.trim()
      ? `<div class="takeaways-rich content">${sanitizeRichHtml(article.keyTakeawaysHtml)}</div>`
      : article.keyTakeaways?.length
        ? article.keyTakeaways
            .map(
              (item, index) => `
                <div class="takeaway">
                  <div class="takeaway-number">${index + 1}</div>
                  <div class="takeaway-text content">${sanitizeRichHtml(item.point || "")}</div>
                </div>
              `,
            )
            .join("")
        : "";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(metaTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDescription)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <meta name="author" content="${escapeHtml(authorName)}">

  <!-- Icons -->
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">

  <!-- Open Graph -->
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Namahastro">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="${escapeHtml(ogTitle)}">
  <meta property="og:description" content="${escapeHtml(ogDescription)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(featuredImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeHtml(featuredImageAlt)}">
  <meta property="article:published_time" content="${escapeHtml(publishedIso)}">
  <meta property="article:modified_time" content="${escapeHtml(modifiedIso)}">
  <meta property="article:author" content="${escapeHtml(`${SITE_URL}/author/${authorSlug}/`)}">
  <meta property="article:publisher" content="${escapeHtml(FACEBOOK_PUBLISHER)}">
  <meta property="article:section" content="${escapeHtml(article.category || "Astrology")}">
  ${tags.map((tag) => `<meta property="article:tag" content="${escapeHtml(tag)}">`).join("\n  ")}

  <!-- Twitter / X -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}">
  <meta name="twitter:description" content="${escapeHtml(ogDescription)}">
  <meta name="twitter:image" content="${escapeHtml(featuredImage)}">
  <meta name="twitter:image:alt" content="${escapeHtml(featuredImageAlt)}">

  <!-- Schema: BlogPosting -->
  <script type="application/ld+json">${safeJsonLd(blogPostingSchema)}</script>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet">

  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; min-height: 100%; overflow-x: hidden; }
    body {
      background-color: #ffffff;
      color: #2d3748;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.85;
      -webkit-font-smoothing: antialiased;
    }
    ${SHARED_CHROME_STYLES}

    .page-main-container {
      max-width: 1320px;
      width: 100%;
      margin: 32px auto 60px;
      padding: 0 28px;
    }
    .breadcrumb {
      font-size: 13px;
      color: #64748b;
      margin-bottom: 20px;
    }
    .breadcrumb a { color: #6d28d9; text-decoration: none; font-weight: 600; }
    .hero-section {
      display: flex;
      gap: 36px;
      align-items: flex-start;
      margin-bottom: 35px;
      width: 100%;
    }
    .hero-image-col { flex: 1; min-width: 0; }
    .hero-banner {
      width: 100%;
      max-height: 460px;
      min-height: 320px;
      object-fit: cover;
      display: block;
      border-radius: 14px;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.06);
    }
    .hero-recent-col { flex: 0 0 350px; width: 350px; }
    .recent-heading { color: #d97706; font-size: 20px; font-weight: 700; margin-bottom: 16px; }
    .recent-list { display: flex; flex-direction: column; gap: 16px; }
    .recent-card {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      text-decoration: none;
      color: inherit;
      transition: transform 0.15s ease;
    }
    .recent-card:hover { transform: translateX(3px); }
    .recent-card-thumb {
      width: 95px;
      height: 68px;
      border-radius: 8px;
      overflow: hidden;
      flex-shrink: 0;
      background: #f1f5f9;
    }
    .recent-card-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .recent-thumb-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #fdf8eb;
      font-size: 22px;
    }
    .recent-card-title {
      color: #d97706;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.45;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .recent-card:hover .recent-card-title { color: #b45309; }
    .blog-info-wrapper { width: 100%; max-width: 960px; }
    .blog-category {
      display: inline-flex;
      padding: 6px 16px;
      border-radius: 50px;
      background: #fdf8eb;
      color: #b48a14;
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 18px;
      border: 1px solid #f4e8cb;
    }
    h1.blog-title {
      font-size: 40px;
      line-height: 1.28;
      font-weight: 800;
      margin-bottom: 16px;
      color: #0f172a;
      letter-spacing: -0.02em;
      overflow-wrap: anywhere;
    }
    .subtitle { font-size: 20px; color: #475569; line-height: 1.6; margin-bottom: 22px; }
    .meta {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
      color: #64748b;
      font-size: 14.5px;
      font-weight: 500;
      padding-bottom: 24px;
      margin-bottom: 28px;
      border-bottom: 1px solid #f1f5f9;
    }
    .summary {
      padding: 24px 28px;
      border-left: 4px solid #b48a14;
      background: #fdfbf7;
      border-radius: 0 14px 14px 0;
      margin-bottom: 35px;
      border-top: 1px solid #f8f1e1;
      border-right: 1px solid #f8f1e1;
      border-bottom: 1px solid #f8f1e1;
    }
    .summary h2 { color: #b48a14; font-size: 19px; font-weight: 700; margin-bottom: 8px; }
    .summary p { color: #475569; font-size: 16px; line-height: 1.7; }
    .author {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 18px 22px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      margin: 30px 0 40px;
      max-width: 600px;
    }
    .author img { width: 54px; height: 54px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .author-name { font-weight: 700; color: #0f172a; font-size: 15.5px; }
    .author-designation { color: #64748b; font-size: 13.5px; }
    .section { margin-top: 40px; width: 100%; }
    .section-title {
      color: #0f172a;
      font-size: 24px;
      font-weight: 800;
      margin-bottom: 20px;
      padding-bottom: 8px;
      border-bottom: 2px solid #f4e8cb;
    }
    .content {
      width: 100%;
      font-size: 17px;
      color: #334155;
      line-height: 1.85;
      overflow-wrap: anywhere;
    }
    .content * { max-width: 100%; box-sizing: border-box; }
    .content p { margin: 0 0 18px 0; }
    .content h1, .content h2, .content h3, .content h4 { color: #0f172a; font-weight: 700; margin: 28px 0 12px; line-height: 1.35; }
    .content h2 { font-size: 24px; color: #926f0d; border-bottom: 1px solid #f3e9d2; padding-bottom: 6px; }
    .content img { display: block; max-width: 100%; height: auto; border-radius: 12px; margin: 24px auto; }
    .content ul, .content ol { margin: 14px 0 20px 24px; }
    .content li { margin-bottom: 8px; }
    .content a { color: #b48a14; text-decoration: underline; font-weight: 600; }
    .content table { display: block; overflow-x: auto; border-collapse: collapse; margin: 22px 0; }
    .content th, .content td { padding: 10px 14px; border: 1px solid #e2e8f0; }
    .takeaways-rich {
      padding: 20px 24px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      font-size: 16px;
    }
    .takeaway {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 16px 20px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      margin-bottom: 12px;
    }
    .takeaway-number {
      width: 30px;
      height: 30px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: #b48a14;
      color: #ffffff;
      font-weight: 700;
      font-size: 13.5px;
      flex-shrink: 0;
    }
    .takeaway-text { flex: 1; font-size: 16px; line-height: 1.6; }
    .takeaway-text p:last-child { margin-bottom: 0; }
    .quote {
      margin: 40px 0;
      padding: 28px 30px;
      background: #fffcf4;
      border-radius: 16px;
      border-left: 5px solid #b48a14;
      font-size: 19px;
      line-height: 1.6;
      font-style: italic;
      color: #1e293b;
    }
    .quote-author { display: block; margin-top: 12px; color: #b48a14; font-size: 15px; font-style: normal; font-weight: 600; }
    .tags { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .tag { padding: 6px 14px; border-radius: 50px; background: #f1f5f9; color: #475569; font-size: 13px; font-weight: 500; border: 1px solid #e2e8f0; }

    @media (max-width: 992px) {
      .hero-section { flex-direction: column; gap: 28px; }
      .hero-recent-col { width: 100%; flex: auto; }
      h1.blog-title { font-size: 30px; }
    }
    @media (max-width: 768px) {
      .page-main-container { padding: 0 18px; margin-top: 22px; }
      .hero-banner { min-height: 220px; max-height: 300px; }
      h1.blog-title { font-size: 24px; }
      .subtitle { font-size: 16px; }
      .content { font-size: 16px; }
    }
  </style>
</head>
<body>
  ${renderHeader("blog")}

  <main class="page-main-container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="${SITE_URL}/">Home</a> &rsaquo; <a href="${SITE_URL}/blog">Blog</a> &rsaquo; <span>${escapeHtml(article.title)}</span>
    </nav>

    <div class="hero-section">
      <div class="hero-image-col">
        <img class="hero-banner" src="${escapeHtml(featuredImage)}" alt="${escapeHtml(featuredImageAlt)}" />
      </div>

      <aside class="hero-recent-col">
        <h3 class="recent-heading">Recent Post:</h3>
        ${
          recentBlogs.length
            ? `<div class="recent-list">
                ${recentBlogs
                  .map(
                    (item) => `
                      <a href="${SITE_URL}/blog/${escapeHtml(item.slug)}" class="recent-card">
                        <div class="recent-card-thumb">
                          ${
                            item.thumbnail || item.bannerImage
                              ? `<img src="${escapeHtml(item.thumbnail || item.bannerImage)}" alt="${escapeHtml(item.title || "Blog")}" loading="lazy" />`
                              : `<div class="recent-thumb-fallback">📖</div>`
                          }
                        </div>
                        <div class="recent-card-body">
                          <h4 class="recent-card-title">${escapeHtml(item.title || "Untitled Article")}</h4>
                        </div>
                      </a>
                    `,
                  )
                  .join("")}
              </div>`
            : `<p style="color:#64748b;font-size:14px;">No recent posts available.</p>`
        }
      </aside>
    </div>

    <article class="blog-info-wrapper">
      ${article.category ? `<div class="blog-category">${escapeHtml(article.category)}</div>` : ""}
      <h1 class="blog-title">${escapeHtml(article.title || "")}</h1>
      ${article.subtitle ? `<div class="subtitle">${escapeHtml(article.subtitle)}</div>` : ""}

      <div class="meta">
        ${article.author?.name ? `<span>✍ ${escapeHtml(article.author.name)}</span>` : ""}
        ${article.readTime ? `<span>⏱ ${escapeHtml(article.readTime)}</span>` : ""}
        ${
          article.publishedDate
            ? `<span>📅 ${escapeHtml(
                new Date(article.publishedDate).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                }),
              )}</span>`
            : ""
        }
      </div>

      ${
        article.summary
          ? `<section class="summary">
              <h2>Overview</h2>
              <p>${escapeHtml(article.summary)}</p>
            </section>`
          : ""
      }

      ${
        article.author
          ? `<div class="author">
              ${article.author.profilePic ? `<img src="${escapeHtml(article.author.profilePic)}" alt="${escapeHtml(authorName)}" />` : ""}
              <div>
                <div class="author-name">${escapeHtml(authorName)}</div>
                <div class="author-designation">${escapeHtml(article.author.designation || "")}</div>
              </div>
            </div>`
          : ""
      }

      ${
        article.mainContent
          ? `<section class="section">
              <h2 class="section-title">Article</h2>
              <div class="content">${sanitizeRichHtml(article.mainContent)}</div>
            </section>`
          : ""
      }

      ${
        keyTakeawaysHtml
          ? `<section class="section">
              <h2 class="section-title">Key Takeaways</h2>
              ${keyTakeawaysHtml}
            </section>`
          : ""
      }

      ${
        article.quote?.text
          ? `<div class="quote">
              "${escapeHtml(article.quote.text)}"
              ${article.quote.author ? `<span class="quote-author">— ${escapeHtml(article.quote.author)}</span>` : ""}
            </div>`
          : ""
      }

      ${
        tags.length
          ? `<section class="section">
              <h2 class="section-title">Tags</h2>
              <div class="tags">
                ${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}
              </div>
            </section>`
          : ""
      }
    </article>
  </main>

  ${renderFooter()}
</body>
</html>`;

    return res.status(200).send(html);
  } catch (error) {
    console.error("Blog Render Error:", error.message);
    return res.status(500).send("<h1>Unable to render blog post right now.</h1>");
  }
};
