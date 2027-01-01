const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const revert = args.includes("--revert");
const root = args.find((a) => !a.startsWith("--")) || ".";
const SUFFIX = ".bak-healer";

const partnerKindSelect = (indent, first) => `
${indent}<div className="input-group">
${indent}  <label>Partner Type</label>
${indent}  <select
${indent}    value={partnerKind}
${indent}    onChange={(e) => setPartnerKind(e.target.value)}
${indent}    disabled={bannerFor !== "partner"}
${indent}  >
${indent}    <option value="all">All partners</option>
${indent}    <option value="astrologer">Astrologer</option>
${indent}    <option value="guru">Spiritual Healer</option>
${indent}    <option value="pandit">Pandit</option>
${indent}  </select>
${indent}</div>
`;

const targets = [
  {
    file: "models/Banner/Banner.js",
    marker: "partnerKind",
    edits: [[
      `    bannerFor:{
      type:String,
      enum:["user", "partner"],
      default:"user"
    },
`,
      `    bannerFor:{
      type:String,
      enum:["user", "partner"],
      default:"user"
    },

    partnerKind: {
      type: String,
      enum: ["all", "astrologer", "guru", "pandit"],
      default: "all"
    },
`]],
  },
  {
    file: "controllers/admin/bannerController.js",
    marker: "partnerKind",
    edits: [
      [`            bannerFor: req.body.bannerFor,\n`, `            bannerFor: req.body.bannerFor,\n            partnerKind: PARTNER_KINDS.includes(req.body.partnerKind) ? req.body.partnerKind : "all",\n`],
      [`        if (req.body.bannerFor !== undefined) updateData.bannerFor = req.body.bannerFor;\n`, `        if (req.body.bannerFor !== undefined) updateData.bannerFor = req.body.bannerFor;\n        if (PARTNER_KINDS.includes(req.body.partnerKind)) updateData.partnerKind = req.body.partnerKind;\n`],
      [`const Banner = require("../../models/Banner/Banner");\n`, `const Banner = require("../../models/Banner/Banner");\n\nconst PARTNER_KINDS = ["all", "astrologer", "guru", "pandit"];\n`],
    ],
  },
  {
    file: "controllers/User/bannerController.js",
    marker: "resolvePartnerKind",
    edits: [
      [`const getPartnerBanners = async (req, res) => {
    try {
        const banners = await findLiveBanners("partner");
`,
       `const resolvePartnerKind = async (req) => {
    const requested = String(req.query.kind || "").toLowerCase();
    if (PARTNER_KINDS.includes(requested) && requested !== "all") return requested;

    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) return null;

    try {
        const decoded = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET || "SECRET_KEY_123");
        if (decoded.role === "pandit") return "pandit";
        if (PARTNER_KINDS.includes(decoded.kind)) return decoded.kind;
        if (!decoded.id || !mongoose.isValidObjectId(decoded.id)) return null;
        const partner = await Partner.findById(decoded.id).select("kind").lean();
        return partner && PARTNER_KINDS.includes(partner.kind) ? partner.kind : null;
    } catch (error) {
        return null;
    }
};

const getPartnerBanners = async (req, res) => {
    try {
        const kind = await resolvePartnerKind(req);
        const all = await findLiveBanners("partner");
        const banners = all.filter(
            (b) => !b.partnerKind || b.partnerKind === "all" || !kind || b.partnerKind === kind
        );
`],
      [`const Card = require("../../models/Banner/Card");\n`, `const Card = require("../../models/Banner/Card");\nconst Partner = require("../../models/Partner/Partner");\nconst jwt = require("jsonwebtoken");\n\nconst PARTNER_KINDS = ["all", "astrologer", "guru", "pandit"];\n`],
    ],
  },
  {
    file: "src/pages/BannerManagement/BannerManagement.jsx",
    marker: "partnerKind",
    edits: [
      [`  const [bannerFor, setBannerFor] = useState("");\n`, `  const [bannerFor, setBannerFor] = useState("");\n  const [partnerKind, setPartnerKind] = useState("all");\n`],
      [`    setBannerFor(banner.bannerFor);\n`, `    setBannerFor(banner.bannerFor);\n    setPartnerKind(banner.partnerKind || "all");\n`],
      [`    setBannerFor("");\n`, `    setBannerFor("");\n    setPartnerKind("all");\n`],
      [`    formData.append("bannerFor", bannerFor);\n    appendOffer(formData, offer);\n\n    if (bannerImageFile) {`, `    formData.append("bannerFor", bannerFor);\n    formData.append("partnerKind", bannerFor === "partner" ? partnerKind : "all");\n    appendOffer(formData, offer);\n\n    if (bannerImageFile) {`],
      [`      formData.append("bannerFor", bannerFor);\n      appendOffer(formData, offer);\n      formData.append("isActive", bannerStatus === "active");`, `      formData.append("bannerFor", bannerFor);\n      formData.append("partnerKind", bannerFor === "partner" ? partnerKind : "all");\n      appendOffer(formData, offer);\n      formData.append("isActive", bannerStatus === "active");`],
      [`                    <option value="">Select...</option>
                    <option value="user">User</option>
                    <option value="partner">Partner</option>
                  </select>
                </div>
`, `                    <option value="">Select...</option>
                    <option value="user">User</option>
                    <option value="partner">Partner</option>
                  </select>
                </div>
${partnerKindSelect("                ")}`],
      [`                  <option value="">Select Banner For</option>
                  <option value="user">User</option>
                  <option value="partner">Partner</option>
                </select>
              </div>
`, `                  <option value="">Select Banner For</option>
                  <option value="user">User</option>
                  <option value="partner">Partner</option>
                </select>
              </div>
${partnerKindSelect("              ")}`],
    ],
  },
  {
    file: "app/Screens/login/login.tsx",
    marker: "SPIRITUAL HEALER MOBILE",
    edits: [
      [`                    GURU\n`, `                    HEALER\n`],
      [`"GURU MOBILE NUMBER"`, `"SPIRITUAL HEALER MOBILE NUMBER"`],
    ],
  },
  {
    file: "app/Screens/registerMobile/registerMobile.tsx",
    marker: "HEALER",
    edits: [[`                    GURU\n`, `                    HEALER\n`]],
  },
];

let failed = false;
let touched = 0;
for (const j of targets) {
  const p = path.join(root, j.file);
  const bak = p + SUFFIX;
  if (revert) {
    if (fs.existsSync(bak)) {
      if (!dry) { fs.copyFileSync(bak, p); fs.unlinkSync(bak); }
      console.log("reverted", j.file);
    }
    continue;
  }
  if (!fs.existsSync(p)) continue;
  const raw = fs.readFileSync(p);
  const bom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  let t = raw.toString("utf8").replace(/^\uFEFF/, "");
  const crlf = t.includes("\r\n");
  t = t.replace(/\r\n/g, "\n");
  if (t.includes(j.marker)) { console.log("already patched", j.file); continue; }
  for (const [o, n] of j.edits) {
    const c = t.split(o).length - 1;
    if (c !== 1) {
      console.error(`${j.file}: expected 1 match, found ${c} for:\n${o.slice(0, 90)}`);
      failed = true;
      break;
    }
    t = t.replace(o, () => n);
  }
  if (failed) break;
  if (crlf) t = t.replace(/\n/g, "\r\n");
  const out = Buffer.concat([bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(t, "utf8")]);
  if (!dry) { fs.copyFileSync(p, bak); fs.writeFileSync(p, out); }
  touched++;
  console.log(dry ? "would patch" : "patched", j.file);
}
if (failed) process.exit(1);
if (!revert && touched === 0) console.log("Nothing to patch in this folder.");
