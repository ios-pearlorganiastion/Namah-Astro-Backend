import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FaPlus, FaEdit, FaTrashAlt, FaTicketAlt } from "react-icons/fa";
import { getCoupons, createCoupon, updateCoupon, deleteCoupon } from "../../api/Controller/coupon";
import { getProductCategories } from "../../api/Controller/product";
import "./Coupons.css";

const pad = (n) => String(n).padStart(2, "0");

const toDateInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const emptyForm = () => {
  const start = new Date();
  const end = new Date();
  end.setMonth(end.getMonth() + 1);
  return {
    code: "",
    title: "",
    description: "",
    discountType: "PERCENTAGE",
    discountValue: "",
    minimumOrderAmount: 0,
    maximumDiscount: 0,
    usageLimit: 0,
    perUserLimit: 1,
    newUsersOnly: false,
    applicableCategories: [],
    isPublic: true,
    startDate: toDateInput(start),
    endDate: toDateInput(end),
    isActive: true,
  };
};

const offerText = (c) =>
  c.discountType === "PERCENTAGE"
    ? `${c.discountValue}% off${c.maximumDiscount > 0 ? ` up to ₹${c.maximumDiscount}` : ""}`
    : `₹${c.discountValue} off`;

const ruleChips = (c) => {
  const chips = [];
  if (c.minimumOrderAmount > 0) chips.push(`Min ₹${c.minimumOrderAmount}`);
  if (c.newUsersOnly) chips.push("First order");
  if (c.perUserLimit > 0) chips.push(`${c.perUserLimit}/user`);
  if (c.applicableCategories?.length > 0) chips.push(`${c.applicableCategories.length} categories`);
  if (c.isPublic === false) chips.push("Hidden from list");
  return chips;
};

const statusOf = (c) => {
  const now = new Date();
  if (!c.isActive) return { label: "Inactive", cls: "off" };
  if (new Date(c.endDate) < now) return { label: "Expired", cls: "off" };
  if (new Date(c.startDate) > now) return { label: "Scheduled", cls: "soon" };
  if (c.usageLimit > 0 && c.usedCount >= c.usageLimit) return { label: "Used up", cls: "off" };
  return { label: "Live", cls: "on" };
};

export default function Coupons() {
  const [coupons, setCoupons] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await getCoupons();
      setCoupons(res.data || []);
    } catch (err) {
      toast.error(err?.message || "Failed to load coupons");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    (async () => {
      try {
        const res = await getProductCategories();
        const list = res?.categories || res?.data || res || [];
        setCategories(Array.isArray(list) ? list : []);
      } catch (err) {
        setCategories([]);
      }
    })();
  }, []);

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((c) => [String(c._id), c.name || c.title]));
    return (id) => map.get(String(id)) || id;
  }, [categories]);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const openAdd = () => {
    setEditingId("");
    setForm(emptyForm());
    setShowForm(true);
  };

  const openEdit = (c) => {
    setEditingId(c._id);
    setForm({
      code: c.code,
      title: c.title,
      description: c.description || "",
      discountType: c.discountType,
      discountValue: c.discountValue,
      minimumOrderAmount: c.minimumOrderAmount || 0,
      maximumDiscount: c.maximumDiscount || 0,
      usageLimit: c.usageLimit || 0,
      perUserLimit: c.perUserLimit || 0,
      newUsersOnly: Boolean(c.newUsersOnly),
      applicableCategories: (c.applicableCategories || []).map(String),
      isPublic: c.isPublic !== false,
      startDate: toDateInput(c.startDate),
      endDate: toDateInput(c.endDate),
      isActive: c.isActive !== false,
    });
    setShowForm(true);
  };

  const toggleCategory = (id) =>
    set({
      applicableCategories: form.applicableCategories.includes(id)
        ? form.applicableCategories.filter((x) => x !== id)
        : [...form.applicableCategories, id],
    });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.title.trim() || !form.discountValue) {
      toast.warn("Code, title and discount value are required");
      return;
    }
    const payload = {
      ...form,
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      discountValue: Number(form.discountValue),
      minimumOrderAmount: Number(form.minimumOrderAmount) || 0,
      maximumDiscount: form.discountType === "PERCENTAGE" ? Number(form.maximumDiscount) || 0 : 0,
      usageLimit: Number(form.usageLimit) || 0,
      perUserLimit: Number(form.perUserLimit) || 0,
    };
    try {
      setSaving(true);
      if (editingId) {
        await updateCoupon(editingId, payload);
        toast.success("Coupon updated");
      } else {
        await createCoupon(payload);
        toast.success("Coupon created");
      }
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err?.message || "Failed to save coupon");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c) => {
    try {
      await updateCoupon(c._id, { isActive: !c.isActive });
      setCoupons((prev) => prev.map((x) => (x._id === c._id ? { ...x, isActive: !c.isActive } : x)));
    } catch (err) {
      toast.error(err?.message || "Failed to update coupon");
    }
  };

  const confirmDelete = async () => {
    try {
      await deleteCoupon(toDelete._id);
      toast.success("Coupon deleted");
      setToDelete(null);
      load();
    } catch (err) {
      toast.error(err?.message || "Failed to delete coupon");
    }
  };

  return (
    <div className="cp-page">
      <div className="cp-header">
        <div>
          <h2>
            <FaTicketAlt /> Shop coupons
          </h2>
          <p>
            Create discount coupons with eligibility rules. Link them to a banner from Banner Management so users can
            claim them from the home screen.
          </p>
        </div>
        <button className="cp-btn primary" onClick={openAdd}>
          <FaPlus /> New coupon
        </button>
      </div>

      <div className="cp-card">
        {loading ? (
          <div className="cp-empty">Loading coupons...</div>
        ) : coupons.length === 0 ? (
          <div className="cp-empty">No coupons yet. Click "New coupon" to create one.</div>
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Offer</th>
                  <th>Rules</th>
                  <th>Used</th>
                  <th>Valid</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const status = statusOf(c);
                  return (
                    <tr key={c._id}>
                      <td>
                        <span className="cp-code">{c.code}</span>
                        <div className="cp-sub">{c.title}</div>
                      </td>
                      <td>{offerText(c)}</td>
                      <td>
                        <div className="cp-chips">
                          {ruleChips(c).map((chip) => (
                            <span key={chip} className="cp-chip">
                              {chip}
                            </span>
                          ))}
                          {ruleChips(c).length === 0 && <span className="cp-sub">None</span>}
                        </div>
                      </td>
                      <td>
                        {c.usedCount || 0}
                        {c.usageLimit > 0 ? ` / ${c.usageLimit}` : ""}
                      </td>
                      <td className="cp-sub">
                        {toDateInput(c.startDate)} to {toDateInput(c.endDate)}
                      </td>
                      <td>
                        <button
                          className={`cp-status ${status.cls}`}
                          title="Click to switch on or off"
                          onClick={() => toggleActive(c)}
                        >
                          {status.label}
                        </button>
                      </td>
                      <td className="cp-actions">
                        <button className="cp-icon" title="Edit" onClick={() => openEdit(c)}>
                          <FaEdit />
                        </button>
                        <button className="cp-icon danger" title="Delete" onClick={() => setToDelete(c)}>
                          <FaTrashAlt />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div className="cp-overlay" onClick={() => setShowForm(false)}>
          <form className="cp-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
            <h3>{editingId ? "Edit coupon" : "New coupon"}</h3>

            <div className="cp-grid">
              <label>
                Code
                <input
                  value={form.code}
                  onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                  placeholder="WELCOME100"
                  maxLength={20}
                />
              </label>
              <label>
                Title
                <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Welcome offer" />
              </label>
            </div>

            <label>
              Description (shown to users)
              <input
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder="Flat ₹100 off on your first order"
              />
            </label>

            <div className="cp-grid">
              <label>
                Discount type
                <select value={form.discountType} onChange={(e) => set({ discountType: e.target.value })}>
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FIXED">Fixed amount</option>
                </select>
              </label>
              <label>
                {form.discountType === "PERCENTAGE" ? "Percent off" : "Amount off (₹)"}
                <input
                  type="number"
                  min="1"
                  max={form.discountType === "PERCENTAGE" ? 100 : undefined}
                  value={form.discountValue}
                  onChange={(e) => set({ discountValue: e.target.value })}
                />
              </label>
              {form.discountType === "PERCENTAGE" && (
                <label>
                  Maximum discount (₹, 0 = no cap)
                  <input
                    type="number"
                    min="0"
                    value={form.maximumDiscount}
                    onChange={(e) => set({ maximumDiscount: e.target.value })}
                  />
                </label>
              )}
              <label>
                Minimum order (₹)
                <input
                  type="number"
                  min="0"
                  value={form.minimumOrderAmount}
                  onChange={(e) => set({ minimumOrderAmount: e.target.value })}
                />
              </label>
            </div>

            <div className="cp-section">Who can use it</div>
            <div className="cp-grid">
              <label>
                Total uses (0 = unlimited)
                <input
                  type="number"
                  min="0"
                  value={form.usageLimit}
                  onChange={(e) => set({ usageLimit: e.target.value })}
                />
              </label>
              <label>
                Uses per user (0 = unlimited)
                <input
                  type="number"
                  min="0"
                  value={form.perUserLimit}
                  onChange={(e) => set({ perUserLimit: e.target.value })}
                />
              </label>
            </div>

            <label className="cp-check">
              <input
                type="checkbox"
                checked={form.newUsersOnly}
                onChange={(e) => set({ newUsersOnly: e.target.checked })}
              />
              First order only (users with no earlier order)
            </label>

            <label className="cp-check">
              <input type="checkbox" checked={form.isPublic} onChange={(e) => set({ isPublic: e.target.checked })} />
              Show in the "Available coupons" list in the app (turn off for banner-only offers)
            </label>

            {categories.length > 0 && (
              <>
                <div className="cp-section">Limit to categories (leave empty for all products)</div>
                <div className="cp-cats">
                  {categories.map((c) => (
                    <button
                      type="button"
                      key={c._id}
                      className={`cp-cat ${form.applicableCategories.includes(String(c._id)) ? "on" : ""}`}
                      onClick={() => toggleCategory(String(c._id))}
                    >
                      {categoryName(c._id)}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="cp-grid">
              <label>
                Starts
                <input type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
              </label>
              <label>
                Ends
                <input type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
              </label>
            </div>

            <label className="cp-check">
              <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
              Active
            </label>

            <div className="cp-footer">
              <button type="button" className="cp-btn" onClick={() => setShowForm(false)}>
                Cancel
              </button>
              <button type="submit" className="cp-btn primary" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Create coupon"}
              </button>
            </div>
          </form>
        </div>
      )}

      {toDelete && (
        <div className="cp-overlay" onClick={() => setToDelete(null)}>
          <div className="cp-modal small" onClick={(e) => e.stopPropagation()}>
            <h3>Delete coupon?</h3>
            <p>
              <strong>{toDelete.code}</strong> will be removed. Banners that point to it will stop showing. Orders that
              already used it are not affected.
            </p>
            <div className="cp-footer">
              <button className="cp-btn" onClick={() => setToDelete(null)}>
                Cancel
              </button>
              <button className="cp-btn danger" onClick={confirmDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
