import React, { useEffect, useState } from "react";
import { getProductList, getProductCategories } from "../../api/Controller/product";
import { getBannerCouponOptions } from "../../api/Controller/bannerController";
import "./BannerRedirectFields.css";

export const APP_SCREENS = [
  { value: "shop", label: "Shop" },
  { value: "cart", label: "Cart" },
  { value: "experts", label: "Astrologers" },
  { value: "pooja", label: "Pooja" },
  { value: "wallet", label: "Wallet" },
  { value: "kundli", label: "Kundli" },
  { value: "matching", label: "Kundli matching" },
  { value: "horoscope", label: "Horoscope" },
  { value: "live", label: "Live sessions" },
  { value: "orders", label: "My orders" },
];

const REDIRECT_TYPES = [
  { value: "none", label: "Default (opens Astrologers)" },
  { value: "coupon", label: "Coupon or gift" },
  { value: "product", label: "Product" },
  { value: "category", label: "Shop category" },
  { value: "screen", label: "App screen" },
  { value: "url", label: "Link (URL)" },
];

const HINTS = {
  none: "Tapping the banner opens the Astrologers list. Pick another action for a specific destination.",
  coupon:
    "Tapping opens an offer card showing the discount, the rules and whether this user is eligible. Shop coupons are applied in the cart, wallet gifts are claimed instantly.",
  product: "Tapping opens the selected product.",
  category: "Tapping opens the shop filtered to the selected category.",
  screen: "Tapping opens the selected screen inside the app.",
  url: "Tapping opens the link. Use https://... for websites.",
};

const pad = (n) => String(n).padStart(2, "0");

const toLocalInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const emptyOffer = () => ({
  subtitle: "",
  buttonText: "",
  redirectType: "none",
  redirectId: "",
  redirectUrl: "",
  screen: "",
  couponKind: "shop",
  couponCode: "",
  priority: 0,
  startsAt: "",
  endsAt: "",
});

export const offerFromBanner = (banner) => ({
  subtitle: banner.subtitle || "",
  buttonText: banner.buttonText || "",
  redirectType: banner.redirectType || "none",
  redirectId: banner.redirectId || "",
  redirectUrl: banner.redirectUrl || "",
  screen: banner.screen || "",
  couponKind: banner.couponKind || "shop",
  couponCode: banner.couponCode || "",
  priority: banner.priority ?? 0,
  startsAt: toLocalInput(banner.startsAt),
  endsAt: toLocalInput(banner.endsAt),
});

export const appendOffer = (formData, offer) => {
  const type = offer.redirectType || "none";
  formData.append("subtitle", offer.subtitle || "");
  formData.append("buttonText", offer.buttonText || "");
  formData.append("redirectType", type);
  formData.append("priority", offer.priority === "" ? 0 : offer.priority);
  formData.append("startsAt", offer.startsAt ? new Date(offer.startsAt).toISOString() : "");
  formData.append("endsAt", offer.endsAt ? new Date(offer.endsAt).toISOString() : "");

  if (type === "product" || type === "category") formData.append("redirectId", offer.redirectId || "");
  if (type === "url") formData.append("redirectUrl", offer.redirectUrl || "");
  if (type === "screen") formData.append("screen", offer.screen || "");
  if (type === "coupon") {
    formData.append("couponKind", offer.couponKind || "shop");
    formData.append("couponCode", offer.couponCode || "");
  }
};

export const describeRedirect = (banner) => {
  switch (banner.redirectType) {
    case "coupon":
      return `Coupon · ${banner.couponCode || "-"}`;
    case "product":
      return "Product";
    case "category":
      return "Shop category";
    case "screen": {
      const found = APP_SCREENS.find((s) => s.value === banner.screen);
      return `Screen · ${found ? found.label : banner.screen || "-"}`;
    }
    case "url":
      return banner.redirectUrl || "Link";
    default:
      return "Default (Astrologers)";
  }
};

const unwrap = (res) => res?.products || res?.categories || res?.data || res || [];

export default function BannerRedirectFields({ value, onChange }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [couponOptions, setCouponOptions] = useState({ shop: [], consultation: [] });
  const [loadError, setLoadError] = useState("");

  const set = (patch) => onChange({ ...value, ...patch });
  const type = value.redirectType || "none";

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoadError("");
        if (type === "product" && products.length === 0) {
          const list = unwrap(await getProductList());
          if (!cancelled) setProducts(Array.isArray(list) ? list : []);
        }
        if (type === "category" && categories.length === 0) {
          const list = unwrap(await getProductCategories());
          if (!cancelled) setCategories(Array.isArray(list) ? list : []);
        }
        if (type === "coupon") {
          const res = await getBannerCouponOptions();
          if (!cancelled) setCouponOptions(res.data || { shop: [], consultation: [] });
        }
      } catch (err) {
        if (!cancelled) setLoadError(err?.message || "Could not load options");
      }
    };
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const couponValue = value.couponCode ? `${value.couponKind}:${value.couponCode}` : "";

  return (
    <div className="brf">
      <div className="brf-title">Banner action</div>

      <div className="input-group">
        <label>Subtitle (optional)</label>
        <input
          type="text"
          maxLength={80}
          placeholder="Short line shown under the title"
          value={value.subtitle}
          onChange={(e) => set({ subtitle: e.target.value })}
        />
      </div>

      <div className="input-group">
        <label>When tapped</label>
        <select
          value={type}
          onChange={(e) =>
            set({ redirectType: e.target.value, redirectId: "", redirectUrl: "", screen: "", couponCode: "" })
          }
        >
          {REDIRECT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <small className="brf-hint">{HINTS[type]}</small>
      </div>

      {type === "product" && (
        <div className="input-group">
          <label>Product</label>
          <select value={value.redirectId} onChange={(e) => set({ redirectId: e.target.value })}>
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name || p.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {type === "category" && (
        <div className="input-group">
          <label>Shop category</label>
          <select value={value.redirectId} onChange={(e) => set({ redirectId: e.target.value })}>
            <option value="">Select category...</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name || c.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {type === "screen" && (
        <div className="input-group">
          <label>App screen</label>
          <select value={value.screen} onChange={(e) => set({ screen: e.target.value })}>
            <option value="">Select screen...</option>
            {APP_SCREENS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {type === "url" && (
        <div className="input-group">
          <label>Link</label>
          <input
            type="text"
            placeholder="https://example.com/offer"
            value={value.redirectUrl}
            onChange={(e) => set({ redirectUrl: e.target.value })}
          />
        </div>
      )}

      {type === "coupon" && (
        <>
          <div className="input-group">
            <label>Coupon or gift</label>
            <select
              value={couponValue}
              onChange={(e) => {
                const [kind, ...rest] = e.target.value.split(":");
                set({ couponKind: kind || "shop", couponCode: rest.join(":") });
              }}
            >
              <option value="">Select coupon...</option>
              {couponOptions.shop?.length > 0 && (
                <optgroup label="Shop discount coupons">
                  {couponOptions.shop.map((c) => (
                    <option key={c._id} value={`shop:${c.code}`}>
                      {c.code} · {c.title}
                      {c.isActive ? "" : " (inactive)"}
                    </option>
                  ))}
                </optgroup>
              )}
              {couponOptions.consultation?.length > 0 && (
                <optgroup label="Wallet gift (free consultation credit)">
                  {couponOptions.consultation.map((c) => (
                    <option key={c._id} value={`consultation:${c.code}`}>
                      {c.code} · ₹{c.amount} wallet credit
                      {c.isActive ? "" : " (inactive)"}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {couponOptions.shop?.length === 0 && couponOptions.consultation?.length === 0 && (
              <small className="brf-hint">No coupons yet. Create one in the Coupons page first.</small>
            )}
          </div>

          <div className="input-group">
            <label>Button text (optional)</label>
            <input
              type="text"
              maxLength={24}
              placeholder="Claim offer"
              value={value.buttonText}
              onChange={(e) => set({ buttonText: e.target.value })}
            />
          </div>
        </>
      )}

      <div className="brf-grid">
        <div className="input-group">
          <label>Priority (lower shows first)</label>
          <input
            type="number"
            min="0"
            value={value.priority}
            onChange={(e) => set({ priority: e.target.value })}
          />
        </div>
        <div className="input-group">
          <label>Show from (optional)</label>
          <input
            type="datetime-local"
            value={value.startsAt}
            onChange={(e) => set({ startsAt: e.target.value })}
          />
        </div>
        <div className="input-group">
          <label>Show until (optional)</label>
          <input
            type="datetime-local"
            value={value.endsAt}
            onChange={(e) => set({ endsAt: e.target.value })}
          />
        </div>
      </div>

      {loadError && <small className="brf-error">{loadError}</small>}
    </div>
  );
}
