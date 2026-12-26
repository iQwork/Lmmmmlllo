import React, { useEffect, useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PRIMARY_ADMIN_EMAIL } from '../../lib/firebase';
import {
  addAdminRecord,
  fetchAdminsList,
  removeAdminRecord,
  saveStoreSettingsAdmin,
} from '../../lib/firestoreService';
import { type AdminUser, type StoreSettings } from '../../types/store';

interface AdminSettingsProps {
  settings: StoreSettings;
  onRefreshSettings: () => Promise<void>;
}

export function AdminSettings({ settings, onRefreshSettings }: AdminSettingsProps) {
  const { user } = useAuth();

  // Store settings form
  const [storeName, setStoreName] = useState(settings.storeName);
  const [currency, setCurrency] = useState(settings.currency);
  const [shippingFee, setShippingFee] = useState(settings.shippingFee);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(
    settings.freeShippingThreshold
  );
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [announcementText, setAnnouncementText] = useState(settings.announcementText);
  const [ordersOpen, setOrdersOpen] = useState(settings.ordersOpen);

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admins list
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setStoreName(settings.storeName);
    setCurrency(settings.currency);
    setShippingFee(settings.shippingFee);
    setFreeShippingThreshold(settings.freeShippingThreshold);
    setContactPhone(settings.contactPhone);
    setContactEmail(settings.contactEmail);
    setAnnouncementText(settings.announcementText);
    setOrdersOpen(settings.ordersOpen);
  }, [settings]);

  const loadAdmins = async () => {
    try {
      const list = await fetchAdminsList();
      setAdmins(list);
    } catch {
      setAdmins([]);
    }
  };

  useEffect(() => {
    void loadAdmins();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      await saveStoreSettingsAdmin({
        storeName,
        currency,
        shippingFee: Number(shippingFee),
        freeShippingThreshold: Number(freeShippingThreshold),
        contactPhone,
        contactEmail,
        announcementText,
        ordersOpen,
      });
      await onRefreshSettings();
      setSettingsMsg({ type: 'ok', text: 'تم حفظ إعدادات المتجر بنجاح.' });
    } catch {
      setSettingsMsg({ type: 'err', text: 'تعذر حفظ الإعدادات. يرجى مراجعة القيم المدخلة.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingAdmin(true);
    setAdminMsg(null);
    try {
      await addAdminRecord(
        {
          uid: newUid,
          email: newEmail,
          displayName: newName,
        },
        user.uid
      );
      setNewUid('');
      setNewEmail('');
      setNewName('');
      await loadAdmins();
      setAdminMsg({ type: 'ok', text: 'تمت إضافة المشرف الجديد بنجاح.' });
    } catch {
      setAdminMsg({ type: 'err', text: 'تعذر إضافة المشرف. تحقق من صيغة UID والبريد.' });
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setAdminMsg(null);
    try {
      await removeAdminRecord(uid);
      await loadAdmins();
      setAdminMsg({ type: 'ok', text: 'تمت إزالة صلاحيات المشرف.' });
    } catch {
      setAdminMsg({ type: 'err', text: 'تعذر إزالة المشرف.' });
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      {/* Store Settings */}
      <div className="bg-white border border-[#E4E0D8] p-6">
        <h2 className="text-lg font-semibold text-[#1A1917] mb-1">إعدادات المتجر والشحن</h2>
        <p className="text-xs text-[#615D55] mb-6">
          تُطبّق رسوم الشحن وحد الشحن المجاني تلقائياً في واجهة الطلب وتُتحقق منها في قواعد أمان Firestore.
        </p>

        {settingsMsg && (
          <div
            className={`p-3 mb-4 text-xs border ${
              settingsMsg.type === 'ok'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {settingsMsg.text}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                اسم المتجر *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#423F39]">العملة *</label>
                {currency !== 'د.ع' && (
                  <button
                    type="button"
                    onClick={() => setCurrency('د.ع')}
                    className="text-[11px] font-medium text-[#7D632F] hover:text-[#1A1917]"
                  >
                    استخدام الدينار العراقي (د.ع)
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                maxLength={12}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                placeholder="د.ع"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                رسوم الشحن الثابتة ({currency || 'د.ع'})
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                step="1"
                value={shippingFee}
                onChange={(e) => setShippingFee(Number(e.target.value))}
                placeholder="مثال: 5000"
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                حد الشحن المجاني (0 لتعطيله)
              </label>
              <input
                type="number"
                min={0}
                max={100000000}
                step="1"
                value={freeShippingThreshold}
                onChange={(e) => setFreeShippingThreshold(Number(e.target.value))}
                placeholder="مثال: 100000"
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                هاتف التواصل
              </label>
              <input
                type="text"
                maxLength={30}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm tabular-nums"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#423F39] mb-1.5">
                البريد الإلكتروني للدعم
              </label>
              <input
                type="email"
                maxLength={120}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#423F39] mb-1.5">
              نص الشريط الإعلاني العلوي (اختياري)
            </label>
            <input
              type="text"
              maxLength={160}
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="مثال: توصيل مجاني للطلبات فوق 100,000 د.ع"
              className="w-full h-10 px-3 bg-white border border-[#E4E0D8] text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#1A1917] pt-1">
            <input
              type="checkbox"
              checked={ordersOpen}
              onChange={(e) => setOrdersOpen(e.target.checked)}
              className="w-4 h-4 accent-[#121211]"
            />
            <span>فتح استقبال طلبات جديدة من العملاء</span>
          </label>

          <div className="pt-3 border-t border-[#E4E0D8]">
            <button
              type="submit"
              disabled={savingSettings}
              className="h-10 px-6 bg-[#121211] text-white text-sm font-medium hover:bg-[#2A2825] disabled:opacity-50"
            >
              {savingSettings ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
            </button>
          </div>
        </form>
      </div>

      {/* Admins Management */}
      <div className="bg-white border border-[#E4E0D8] p-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-[#1A1917] mb-1">صلاحيات المديرين</h2>
          <p className="text-xs text-[#615D55]">
            المدير الأساسي الموثق في قواعد الأمان:{' '}
            <span className="font-mono text-[#1A1917]" dir="ltr">
              {PRIMARY_ADMIN_EMAIL}
            </span>
          </p>
        </div>

        {adminMsg && (
          <div
            className={`p-3 text-xs border ${
              adminMsg.type === 'ok'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {adminMsg.text}
          </div>
        )}

        <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={newUid}
            onChange={(e) => setNewUid(e.target.value)}
            placeholder="معرف UID"
            className="h-10 px-3 border border-[#E4E0D8] text-xs font-mono"
            dir="ltr"
          />
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="البريد الإلكتروني"
            className="h-10 px-3 border border-[#E4E0D8] text-xs font-mono"
            dir="ltr"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="الاسم"
              className="flex-1 h-10 px-3 border border-[#E4E0D8] text-sm min-w-0"
            />
            <button
              type="submit"
              disabled={savingAdmin}
              className="h-10 px-4 bg-[#121211] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#2A2825] disabled:opacity-50 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </div>
        </form>

        {admins.length > 0 && (
          <div className="divide-y divide-[#E4E0D8] border border-[#E4E0D8]">
            {admins.map((adm) => (
              <div key={adm.uid} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#1A1917]">{adm.displayName || adm.email}</p>
                  <p className="text-xs text-[#615D55] font-mono truncate" dir="ltr">
                    {adm.email} · {adm.uid}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAdmin(adm.uid)}
                  className="p-2 text-[#615D55] hover:text-[#B91C1C]"
                  aria-label="إزالة المشرف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
