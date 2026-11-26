import { ImagePlus, ShieldAlert, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, Category, Product, ProductCondition, ProductType, User } from '../types.ts';

interface SellProductViewProps {
  user: User | null;
  token: string | null;
  categories: Category[];
  editId?: string;
  onNavigate: (route: AppRoute) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function SellProductView({
  user,
  token,
  categories,
  editId,
  onNavigate,
  onToast,
}: SellProductViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat_books-and-notes');
  const [productType, setProductType] = useState<ProductType>('Sell');
  const [sellingPrice, setSellingPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [condition, setCondition] = useState<ProductCondition>('Like New');
  const [contactPreference, setContactPreference] = useState<'Chat Only' | 'Chat & Phone'>('Chat Only');
  const [availability, setAvailability] = useState('Campus Pickup');
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId || !token) return;
    apiRequest<{ product: Product }>(`/api/products/${editId}`, { token })
      .then((res) => {
        const p = res.product;
        setTitle(p.title);
        setDescription(p.description);
        setCategoryId(p.categoryId);
        setProductType(p.productType);
        setSellingPrice(String(p.sellingPrice || ''));
        setOriginalPrice(p.originalPrice ? String(p.originalPrice) : '');
        setCondition(p.condition);
        setContactPreference(p.contactPreference);
        setAvailability(p.availability);
        setImages(p.images || []);
      })
      .catch((err) => onToast(err.message || 'Unable to load listing', 'error'));
  }, [editId, token]);

  if (!user || !token) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold mb-2">Sign in required</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">
          Only verified UIT RGPV students can publish products on CampusMart.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'auth', mode: 'login' })}
          className="px-5 py-2.5 bg-emerald-700 text-white text-sm font-medium rounded-lg"
        >
          Sign In or Register
        </button>
      </div>
    );
  }

  if (user.verificationStatus !== 'verified' && user.role === 'student') {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="p-6 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-3">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-sm">
            <ShieldAlert className="w-5 h-5" />
            <span>Account Verification Pending</span>
          </div>
          <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            Your enrollment number (<span className="font-mono">{user.enrollmentNumber}</span>) is currently marked as <strong>{user.verificationStatus}</strong>. Only verified UIT RGPV students can publish products.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'auth', mode: 'register' })}
            className="px-4 py-2 bg-[#0F1E36] text-white text-xs font-medium rounded-lg"
          >
            Complete Verification
          </button>
        </div>
      </div>
    );
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (images.length + files.length > 8) {
      onToast('Maximum 8 product images allowed per listing.', 'error');
      return;
    }

    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append('images', f));

    try {
      setUploading(true);
      const res = await apiRequest<{ urls: string[] }>('/api/upload', {
        method: 'POST',
        token,
        body: formData,
        isFormData: true,
      });
      setImages((prev) => [...prev, ...res.urls].slice(0, 8));
      onToast(`${res.urls.length} image(s) uploaded.`, 'success');
    } catch (err: any) {
      onToast(err.message || 'Image upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (targetStatus: 'active' | 'draft') => {
    try {
      setSaving(true);
      const payload = {
        title,
        description,
        categoryId,
        productType,
        sellingPrice: productType === 'Sell' ? Number(sellingPrice || 0) : 0,
        originalPrice: originalPrice ? Number(originalPrice) : null,
        condition,
        contactPreference,
        availability,
        images,
        status: targetStatus,
      };

      if (editId) {
        await apiRequest(`/api/products/${editId}`, { method: 'PATCH', token, body: payload });
        onToast('Listing updated!', 'success');
      } else {
        await apiRequest('/api/products', { method: 'POST', token, body: payload });
        onToast(
          targetStatus === 'draft' ? 'Saved as draft!' : 'Product published to UIT CampusMart!',
          'success'
        );
      }
      onNavigate({ name: 'dashboard', tab: 'listings' });
    } catch (err: any) {
      onToast(err.message || 'Unable to save listing', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 pb-24">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-[#0F1E36] dark:text-white">
          {editId ? 'Edit Product Listing' : 'Post a Product on UIT CampusMart'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sell, exchange, or donate second-hand items exclusively to UIT RGPV students.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit('active');
        }}
        className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-semibold mb-1.5">Product Title</label>
          <input
            type="text"
            required
            minLength={4}
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Casio fx-991ES Plus Scientific Calculator + Manual"
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Condition</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as ProductCondition)}
              className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
            >
              <option value="Brand New">Brand New</option>
              <option value="Like New">Like New</option>
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Listing Type</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'Sell', label: 'Sell for Cash' },
                { id: 'Exchange', label: 'Exchange / Swap' },
                { id: 'Donate', label: 'Donate for Free' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProductType(opt.id)}
                className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                  productType === opt.id
                    ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-slate-50 dark:bg-[#0A1220] border-slate-200 dark:border-[#1E2D45]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {productType === 'Sell' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Selling Price (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="e.g. 550"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Original Price / MRP (Optional ₹)</label>
              <input
                type="number"
                min={0}
                value={originalPrice}
                onChange={(e) => setOriginalPrice(e.target.value)}
                placeholder="e.g. 1200"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1.5">Description</label>
          <textarea
            rows={4}
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe condition, semester applicability, included accessories, and preferred campus meetup spot..."
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Contact Preference</label>
            <select
              value={contactPreference}
              onChange={(e) => setContactPreference(e.target.value as 'Chat Only' | 'Chat & Phone')}
              className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
            >
              <option value="Chat Only">CampusMart Chat Only (Recommended)</option>
              <option value="Chat & Phone">Chat & Verified Student Phone</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Pickup / Availability</label>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
            >
              <option value="Campus Pickup">Campus Pickup (Library / Canteen)</option>
              <option value="Department Block">Department Block</option>
              <option value="Hostel Delivery">Hostel Common Area</option>
            </select>
          </div>
        </div>

        {/* Image Uploader */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold">Product Photos ({images.length}/8)</label>
            <span className="text-[11px] text-slate-500">JPG, PNG, WebP up to 5MB each</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {images.map((url, idx) => (
              <div
                key={idx}
                className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 dark:border-[#1E2D45] bg-slate-100 dark:bg-[#0A1220]"
              >
                <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove image"
                  className="absolute top-1.5 right-1.5 p-1 bg-black/70 text-white rounded-md hover:bg-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            {images.length < 8 && (
              <label className="aspect-[4/3] rounded-lg border-2 border-dashed border-slate-300 dark:border-[#243652] hover:border-emerald-600 flex flex-col items-center justify-center cursor-pointer text-slate-500 hover:text-emerald-700 transition-colors">
                <ImagePlus className="w-5 h-5 mb-1" />
                <span className="text-xs font-medium">{uploading ? 'Uploading...' : 'Add Photos'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-[#1E2D45]">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit('draft')}
            className="px-4 py-2.5 border border-slate-300 dark:border-[#243652] text-sm font-medium rounded-lg"
          >
            Save Draft
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            {saving ? 'Saving...' : editId ? 'Save Changes' : 'Publish Listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
