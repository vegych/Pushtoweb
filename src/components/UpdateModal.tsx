import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Cloud, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { Modal } from './ui/Modal';
import { VersionInfo, checkAppUpdate, getInstalledVersion, GITHUB_RELEASES_URL } from '../utils/version';
import { Language, tr } from '../utils/i18n';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  onShowToast?: (msg: string, type?: 'success' | 'error') => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ isOpen, onClose, lang, onShowToast }) => {
  const [loading, setLoading] = useState(false);
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [downloadBytes, setDownloadBytes] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [installStarted, setInstallStarted] = useState(false);

  const isNative = typeof window !== 'undefined' && Boolean(window.AndroidBridge?.downloadAndInstallApk);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    (window as any).__onApkDownloadProgress = (percent: number, bytes: number, status: string) => {
      setIsDownloading(true);
      setDownloadPercent(percent);
      setDownloadBytes(bytes);
      if (status) setDownloadStatus(status);
      setDownloadError(null);
    };

    (window as any).__onApkDownloadError = (error: string) => {
      setIsDownloading(false);
      setDownloadError(error);
      onShowToast?.(error || tr(lang, 'Ошибка загрузки APK', 'APK download failed'), 'error');
    };

    (window as any).__onApkInstallStarted = () => {
      setIsDownloading(false);
      setInstallStarted(true);
      onShowToast?.(tr(lang, 'Запуск установщика обновлений Android…', 'Launching Android package installer…'), 'success');
    };

    return () => {
      delete (window as any).__onApkDownloadProgress;
      delete (window as any).__onApkDownloadError;
      delete (window as any).__onApkInstallStarted;
    };
  }, [lang, onShowToast]);

  const fetchUpdate = async () => {
    setLoading(true);
    setDownloadError(null);
    setInstallStarted(false);
    try {
      const info = await checkAppUpdate();
      setVersionInfo(info);
    } catch (error) {
      console.error(error);
      onShowToast?.(tr(lang, 'Не удалось проверить обновления', 'Failed to check for updates'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setVersionInfo(null);
      setIsDownloading(false);
      setDownloadPercent(0);
      setDownloadBytes(0);
      setDownloadStatus('');
      setDownloadError(null);
      setInstallStarted(false);
      void fetchUpdate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleStartDownload = () => {
    const apkUrl = versionInfo?.apkDownloadUrl || versionInfo?.downloadUrl;
    if (!apkUrl) return;

    setDownloadError(null);
    setInstallStarted(false);

    if (isNative && window.AndroidBridge?.downloadAndInstallApk) {
      setIsDownloading(true);
      setDownloadPercent(0);
      setDownloadBytes(0);
      setDownloadStatus(tr(lang, 'Подключение к серверу…', 'Connecting to server…'));
      const fileName = versionInfo?.apkFileName || `PushToWeb-v${versionInfo?.latestVersion || 'latest'}.apk`;
      window.AndroidBridge.downloadAndInstallApk(apkUrl, fileName, versionInfo?.apkSha256);
      return;
    }

    const link = document.createElement('a');
    link.href = apkUrl;
    link.download = versionInfo?.apkFileName || 'PushToWeb.apk';
    link.target = '_blank';
    link.rel = 'noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCancelDownload = () => {
    if (isNative && window.AndroidBridge?.cancelApkDownload) {
      window.AndroidBridge.cancelApkDownload();
    }
    setIsDownloading(false);
    setDownloadPercent(0);
    setDownloadStatus(tr(lang, 'Загрузка отменена', 'Download cancelled'));
  };

  const currentVer = getInstalledVersion();
  const latestVer = versionInfo?.latestVersion || currentVer;
  const hasUpdate = Boolean(versionInfo?.hasUpdate);
  const apkFileName = versionInfo?.apkFileName || `PushToWeb-v${latestVer}.apk`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
            <Cloud className="w-4 h-4" aria-hidden="true" />
          </span>
          {hasUpdate
            ? tr(lang, 'Доступно обновление', 'Update available')
            : tr(lang, 'Проверка обновлений', 'Update check')}
        </span>
      }
      maxWidth="lg"
      footer={
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
          <button
            type="button"
            onClick={isDownloading ? handleCancelDownload : onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {isDownloading
              ? tr(lang, 'Отменить загрузку', 'Cancel download')
              : tr(lang, 'Позже', 'Later')}
          </button>
          {hasUpdate && !isDownloading && (
            <button
              type="button"
              onClick={handleStartDownload}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {isNative ? tr(lang, 'Скачать и установить', 'Download and install') : tr(lang, 'Скачать APK', 'Download APK')}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <div className="px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-medium">
            {tr(lang, 'Новая', 'New')}: <span className="font-bold">v{latestVer}</span>
          </div>
          <div className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            {tr(lang, 'Текущая', 'Current')}: <span className="font-mono">v{currentVer}</span>
          </div>
        </div>

        {loading && (
          <div className="py-6 flex items-center justify-center gap-3 text-slate-500 dark:text-slate-400 text-sm">
            <RefreshCw className="w-4 h-4 text-sky-500 animate-spin" aria-hidden="true" />
            {tr(lang, 'Проверка релиза…', 'Checking release…')}
          </div>
        )}

        {!loading && !hasUpdate && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            {tr(lang, 'У вас установлена последняя версия.', 'You are on the latest version.')}
          </div>
        )}

        {!loading && hasUpdate && (
          <>
            {versionInfo?.releaseNotes && (
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {tr(lang, 'Что нового', "What's new")}
                </div>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {versionInfo.releaseNotes}
                </div>
              </div>
            )}

            <dl className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">{tr(lang, 'Файл', 'File')}</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200 break-all mt-0.5">{apkFileName}</dd>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                <dt className="text-slate-500 dark:text-slate-400">{tr(lang, 'Размер', 'Size')}</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">{formatBytes(versionInfo?.apkSize)}</dd>
              </div>
              {versionInfo?.apkSha256 && (
                <div className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                  <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                    SHA-256
                  </dt>
                  <dd className="font-mono text-[10px] text-slate-700 dark:text-slate-300 break-all mt-0.5">
                    {versionInfo.apkSha256}
                  </dd>
                </div>
              )}
            </dl>

            {isDownloading && (
              <div className="space-y-1.5" role="status" aria-live="polite">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>{downloadStatus || tr(lang, 'Загрузка…', 'Downloading…')}</span>
                  <span className="font-mono font-semibold">{downloadPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-[width] duration-200"
                    style={{ width: `${Math.min(100, Math.max(2, downloadPercent))}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {formatBytes(downloadBytes)} / {formatBytes(versionInfo?.apkSize)}
                </div>
              </div>
            )}

            {installStarted && !isDownloading && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                {tr(
                  lang,
                  'Установщик запущен. Подтвердите установку в системном окне.',
                  'Installer launched. Confirm installation in the system dialog.'
                )}
              </div>
            )}

            {downloadError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {downloadError}
              </div>
            )}

            {!isNative && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  lang,
                  'Автоматическая установка доступна только в Android-приложении. В браузере файл будет скачан.',
                  'Automatic installation is available in the Android app. In a browser the file will be downloaded.'
                )}
              </p>
            )}

            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
            >
              {tr(lang, 'Открыть все релизы на GitHub', 'Open all releases on GitHub')}
            </a>
          </>
        )}
      </div>
    </Modal>
  );
};
