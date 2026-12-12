import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Sliders, 
  Smartphone,
  Landmark,
  MessageSquare,
  ShoppingBag,
  Truck,
  Building2,
  Trash2,
  Info,
  Check,
  X,
  Upload,
  RefreshCw,
  Bell,
  MessageSquareText,
  ShieldCheck,
  CheckSquare,
  Square,
  Plus
} from 'lucide-react';
import { AppCategory, AppFilterRule, ForwardingSettings } from '../types';
import { FilterEditModal } from './FilterEditModal';
import { syncDeviceApps } from '../utils/appScanner';
import { Language, tr } from '../utils/i18n';
import { Modal } from './ui/Modal';
import { MessageSandbox } from './MessageSandbox';

interface AppFiltersTabProps {
  rules: AppFilterRule[];
  settings: ForwardingSettings;
  onUpdateRules: (newRules: AppFilterRule[]) => void;
  onUpdateSettings: (newSettings: ForwardingSettings) => void;
  onShowToast: (msg: string, type?: 'success' | 'error') => void;
  lang: Language;
}

export const AppFiltersTab: React.FC<AppFiltersTabProps> = ({
  rules,
  settings,
  onUpdateRules,
  onUpdateSettings,
  onShowToast,
  lang,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled'>('all');
  const [activeCategory, setActiveCategory] = useState<AppCategory | 'all'>('all');
  const [editingRule, setEditingRule] = useState<AppFilterRule | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const categoryLabels: { id: AppCategory | 'all'; label: string }[] = [
    { id: 'all', label: tr(lang, 'Все категории', 'All categories') },
    { id: 'sms', label: tr(lang, 'SMS', 'SMS') },
    { id: 'banking', label: tr(lang, 'Банки', 'Banking') },
    { id: 'messenger', label: tr(lang, 'Мессенджеры', 'Messengers') },
    { id: 'marketplace', label: tr(lang, 'Маркетплейсы', 'Marketplaces') },
    { id: 'delivery', label: tr(lang, 'Доставка', 'Delivery') },
    { id: 'government', label: tr(lang, 'Госуслуги', 'Government') },
    { id: 'system', label: tr(lang, 'Системные', 'System') },
    { id: 'custom', label: tr(lang, 'Свои', 'Custom') },
  ];

  // Filtered rules by search, status, and category
  const filteredRules = useMemo(() => {
    return rules.filter((rule) => {
      // Status filter
      if (statusFilter === 'enabled' && !rule.enabled) return false;

      // Category filter
      if (activeCategory !== 'all' && rule.category !== activeCategory) return false;

      // Search query
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;

      return (
        rule.name.toLowerCase().includes(q) ||
        rule.packageName.toLowerCase().includes(q) ||
        rule.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [rules, statusFilter, activeCategory, searchQuery]);

  // Toggle single rule
  const handleToggleRule = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    onUpdateRules(updated);
  };

  // Batch toggle
  const handleSetAll = (enabled: boolean) => {
    // If a search filter is active, only toggle filtered rules
    if (searchQuery.trim()) {
      const filteredIds = new Set(filteredRules.map((r) => r.id));
      const updated = rules.map((r) => (filteredIds.has(r.id) ? { ...r, enabled } : r));
      onUpdateRules(updated);
      onShowToast(
        tr(
          lang,
          `${enabled ? 'Включено' : 'Отключено'} ${filteredIds.size} найденных приложений`,
          `${enabled ? 'Enabled' : 'Disabled'} ${filteredIds.size} matching apps`
        ),
        'success'
      );
      return;
    }

    const updated = rules.map((r) => ({ ...r, enabled }));
    onUpdateRules(updated);
    onShowToast(enabled ? tr(lang, 'Все приложения включены', 'All apps enabled') : tr(lang, 'Все приложения отключены', 'All apps disabled'), 'success');
  };

  // Save edited rule from modal
  const handleSaveModal = (updatedRule: AppFilterRule) => {
    const exists = rules.some((r) => r.id === updatedRule.id);
    let newRules: AppFilterRule[];
    if (exists) {
      newRules = rules.map((r) => (r.id === updatedRule.id ? updatedRule : r));
    } else {
      newRules = [updatedRule, ...rules];
    }
    onUpdateRules(newRules);
    onShowToast(tr(lang, `Правило "${updatedRule.name}" сохранено`, `Rule "${updatedRule.name}" saved`), 'success');
  };

  // Import apps list from device
  const handleImportApps = () => {
    if (!importText.trim()) return;

    const lines = importText.split('\n').map((l) => l.trim()).filter(Boolean);
    const existingMap = new Map(rules.map((r) => [r.packageName.toLowerCase(), r]));
    const newItems: AppFilterRule[] = [];
    let countAdded = 0;

    for (const rawLine of lines) {
      // Handle lines like "package:com.whatsapp" or "com.whatsapp" or "com.whatsapp WhatsApp"
      let cleanPkg = rawLine.replace(/^package:/i, '').trim();
      let customName = '';

      if (cleanPkg.includes('=')) {
        const parts = cleanPkg.split('=');
        cleanPkg = parts[0].trim();
        customName = parts[1].trim();
      } else if (cleanPkg.includes(' ')) {
        const parts = cleanPkg.split(/\s+/);
        cleanPkg = parts[0].trim();
        customName = parts.slice(1).join(' ').trim();
      }

      if (!cleanPkg || !cleanPkg.includes('.')) continue;

      const lower = cleanPkg.toLowerCase();
      if (existingMap.has(lower)) {
        const existing = existingMap.get(lower)!;
        existing.installedOnDevice = true;
        existing.enabled = true; // turn on imported app
      } else {
        const guessedName =
          customName ||
          cleanPkg
            .split('.')
            .pop()
            ?.replace(/^(app|android|mobile)/, '') ||
          cleanPkg;

        const newRule: AppFilterRule = {
          id: 'imported_' + Math.random().toString(36).substring(2, 9),
          name: guessedName.charAt(0).toUpperCase() + guessedName.slice(1),
          packageName: cleanPkg,
          category: 'custom',
          enabled: false,
          filterMode: 'all',
          keywords: [],
          excludeKeywords: [],
          extractOtp: true,
          silent: false,
          discoveredFromDevice: true,
          installedOnDevice: true,
        };
        newItems.push(newRule);
        existingMap.set(lower, newRule);
        countAdded++;
      }
    }

    const updated = [...newItems, ...rules];
    onUpdateRules(updated);
    setIsImportModalOpen(false);
    setImportText('');
    onShowToast(
      tr(
        lang,
        `Синхронизировано: добавлено ${countAdded} новых приложений с устройства`,
        `Synced: ${countAdded} new apps added from the device`
      ),
      'success'
    );
  };

  // Scan device apps
  const handleScanDeviceApps = () => {
    if (typeof window !== 'undefined' && window.AndroidBridge?.getInstalledApps) {
      const { updatedRules, addedCount, purgedCount } = syncDeviceApps(rules, true);
      onUpdateRules(updatedRules);
      let msg = tr(lang, `Просканировано ${updatedRules.length} приложений устройства.`, `Scanned ${updatedRules.length} device apps.`);
      if (addedCount > 0) msg += tr(lang, ` Добавлено новых: +${addedCount}.`, ` Added: +${addedCount}.`);
      if (purgedCount > 0) msg += tr(lang, ` Очищены отсутствующие: -${purgedCount}.`, ` Removed missing: -${purgedCount}.`);
      onShowToast(msg, 'success');
    } else {
      setIsImportModalOpen(true);
    }
  };

  // Add custom manual app
  const handleAddNewApp = () => {
    const newRule: AppFilterRule = {
      id: 'custom_' + Date.now(),
      name: 'Новое приложение',
      packageName: 'com.example.app',
      category: 'custom',
      enabled: true,
      filterMode: 'all',
      keywords: [],
      excludeKeywords: [],
      extractOtp: true,
      silent: false,
      isCustom: true,
      installedOnDevice: true,
    };
    setEditingRule(newRule);
    setIsModalOpen(true);
  };

  const enabledCount = rules.filter((r) => r.enabled).length;
  const totalCount = rules.length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Device Apps Section Header & Search Bar */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-sky-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                {tr(lang, 'Список приложений устройства', 'Device apps')}
              </h2>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-sky-700 dark:text-sky-300 border border-slate-300 dark:border-slate-700">
                {tr(lang, 'Выбрано', 'Selected')}: {enabledCount} / {totalCount}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              {tr(
                lang,
                'Отметьте приложения, уведомления от которых нужно пересылать в Telegram. Поиск помогает быстро найти нужное.',
                'Select apps whose notifications should be forwarded to Telegram. Use search to find an app quickly.'
              )}
            </p>
          </div>

          {/* Top Actions: Sync & Add */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={handleScanDeviceApps}
              className="px-3.5 py-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-400 border border-sky-500/30 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title={tr(lang, 'Сканировать установленные приложения на Android', 'Scan installed Android apps')}
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
              {tr(lang, 'Сканировать устройство', 'Scan device')}
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              title={tr(lang, 'Вставить список пакетов вручную', 'Paste a package list manually')}
            >
              <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              {tr(lang, 'Импорт списка', 'Import list')}
            </button>
            <button
              type="button"
              onClick={handleAddNewApp}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-sm shadow-sky-600/20"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {tr(lang, 'Добавить приложение', 'Add app')}
            </button>
          </div>
        </div>

        {/* SEARCH BAR (Prominent, instant search as requested) */}
        <div className="relative">
          <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              lang,
              'Быстрый поиск по названию или пакету (Сбер, WhatsApp, Ozon, ru.vtb)…',
              'Search by app name or package (Sber, WhatsApp, Ozon, ru.vtb)…'
            )}
            className="w-full pl-10 pr-10 py-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:border-sky-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={tr(lang, 'Очистить поиск', 'Clear search')}
              className="tap-target absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Category filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label={tr(lang, 'Категории приложений', 'App categories')}>
          {categoryLabels.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={activeCategory === category.id}
              onClick={() => setActiveCategory(category.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                activeCategory === category.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {category.label}
            </button>
          ))}
        </div>

        {/* Quick Filter Tabs & Bulk Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1 border-t border-slate-200 dark:border-slate-800 text-xs">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
            {[
              { id: 'all', label: `${tr(lang, 'Все', 'All')} (${totalCount})` },
              { id: 'enabled', label: `${tr(lang, 'Включенные', 'Enabled')} (${enabledCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-slate-200 dark:bg-slate-800 text-sky-700 dark:text-sky-300 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Bulk Selection shortcuts */}
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 self-end sm:self-auto shrink-0">
            <span>{tr(lang, 'Выбор:', 'Selection:')}</span>
            <button
              type="button"
              onClick={() => handleSetAll(true)}
              className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors font-medium underline"
            >
              {tr(lang, 'Выбрать все', 'Select all')}
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => handleSetAll(false)}
              className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors font-medium underline"
            >
              {tr(lang, 'Снять все', 'Clear all')}
            </button>
          </div>
        </div>
      </div>

      <MessageSandbox settings={settings} rules={rules} lang={lang} />

      {/* APPS LIST (Clean, high-efficiency list with checkboxes) */}
      <div className="space-y-2">
        {filteredRules.map((rule) => {
          const isEnabled = rule.enabled;

          return (
            <div
              key={rule.id}
              className={`px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                isEnabled
                  ? 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700/80 hover:border-sky-400 dark:hover:border-sky-500/60 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-900 opacity-75 hover:opacity-100'
              }`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={isEnabled}
                onClick={() => handleToggleRule(rule.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg px-1 py-0.5"
              >
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                    isEnabled
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-transparent'
                  }`}
                  aria-hidden="true"
                >
                  <Check className="w-3.5 h-3.5" />
                </span>

                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs ${
                    rule.category === 'banking'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : rule.category === 'sms'
                      ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                      : rule.category === 'messenger'
                      ? 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20'
                      : rule.category === 'marketplace' || rule.category === 'delivery'
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                  }`}
                  aria-hidden="true"
                >
                  {rule.category === 'banking' ? (
                    <Landmark className="w-4 h-4" />
                  ) : rule.category === 'sms' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : rule.category === 'messenger' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : rule.category === 'marketplace' ? (
                    <ShoppingBag className="w-4 h-4" />
                  ) : rule.category === 'delivery' ? (
                    <Truck className="w-4 h-4" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                </span>

                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold truncate ${
                        isEnabled ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {rule.name}
                    </span>
                    {(rule.discoveredFromDevice || rule.installedOnDevice) && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 border border-sky-300 dark:border-sky-800/50 text-sky-700 dark:text-sky-400 shrink-0">
                        {tr(lang, 'С устройства', 'On device')}
                      </span>
                    )}
                  </span>
                  <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {rule.packageName}
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {rule.extractOtp && (
                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 text-[11px]">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      2FA
                    </span>
                  )}
                  {rule.filterMode === 'keywords' && (
                    <span className="text-[11px]">
                      {tr(lang, 'Слов', 'Words')}: {rule.keywords.length}
                    </span>
                  )}
                  {rule.filterMode === 'otp_only' && (
                    <span className="text-sky-600 dark:text-sky-400 text-[11px]">
                      {tr(lang, 'Только коды', 'OTP only')}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingRule(rule);
                    setIsModalOpen(true);
                  }}
                  className="tap-target px-2.5 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                  title={tr(lang, 'Настроить ключевые слова и фильтры', 'Configure keywords and filters')}
                  aria-label={tr(lang, `Настроить фильтры для ${rule.name}`, `Configure filters for ${rule.name}`)}
                >
                  <Sliders className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                  <span className="hidden md:inline">{tr(lang, 'Фильтры', 'Filters')}</span>
                </button>
              </div>
            </div>
          );
        })}

        {rules.length === 0 ? (
          <div className="py-12 text-center p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <Smartphone className="w-10 h-10 text-sky-500 mx-auto" aria-hidden="true" />
            <div className="text-slate-900 dark:text-slate-200 font-semibold text-sm">
              {tr(lang, 'Список приложений пуст', 'The app list is empty')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {tr(
                lang,
                'Приложения загружаются с Android-устройства, если у них включены уведомления. Нажмите «Сканировать устройство» или вставьте список пакетов вручную.',
                'Apps are loaded from the Android device when notifications are enabled. Tap “Scan device” or paste a package list manually.'
              )}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleScanDeviceApps}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors flex items-center gap-2 shadow-sm"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr(lang, 'Сканировать устройство', 'Scan device')}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {tr(lang, 'Импорт списка', 'Import list')}
              </button>
            </div>
          </div>
        ) : filteredRules.length === 0 && (
          <div className="py-12 text-center p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <Info className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
            <div className="text-slate-700 dark:text-slate-300 font-semibold text-sm">
              {tr(lang, `По запросу «${searchQuery}» приложений не найдено`, `No apps found for “${searchQuery}”`)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {tr(
                lang,
                'Проверьте написание или добавьте пакет вручную.',
                'Check the spelling or add the package manually.'
              )}
            </p>
          </div>
        )}
      </div>

      {/* Fine-Tuning Modal */}
      <FilterEditModal
        rule={editingRule}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
      />

      {/* Import Device Apps Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title={
          <span className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-sky-500" aria-hidden="true" />
            {tr(lang, 'Импорт списка приложений с Android', 'Import app list from Android')}
          </span>
        }
        maxWidth="xl"
        closeLabel={tr(lang, 'Закрыть', 'Close')}
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setImportText(
                  `com.whatsapp WhatsApp\ncom.idamob.tinkoff.android Т-Банк\nru.sberbankmobile СберБанк\nru.alfabank.mobile.android Альфа-Банк\nru.ozon.app.android Ozon\ncom.wildberries.ru Wildberries\nru.yandex.taxi Яндекс Go\nru.rostel.gosuslugi Госуслуги`
                );
              }}
              className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
            >
              {tr(lang, 'Вставить пример', 'Insert example')}
            </button>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {tr(lang, 'Отмена', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleImportApps}
                disabled={!importText.trim()}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-semibold shadow-sm"
              >
                {tr(lang, 'Синхронизировать', 'Sync')}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            {tr(
              lang,
              'Вставьте список установленных пакетов. Приложения добавятся в общий список и будут включены для пересылки.',
              'Paste installed package names. Apps will be added to the list and enabled for forwarding.'
            )}
          </p>
          <textarea
            rows={7}
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder={`com.whatsapp WhatsApp\ncom.idamob.tinkoff.android Т-Банк\nru.sberbankmobile Сбер\nru.ozon.app.android Ozon\npackage:com.instagram.android`}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-white font-mono text-xs focus:border-sky-500"
          />
        </div>
      </Modal>
    </div>
  );
};
