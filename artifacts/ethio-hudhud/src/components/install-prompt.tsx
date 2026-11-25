import { useEffect, useRef, useState } from 'react';
import { Download, EllipsisVertical, Smartphone } from 'lucide-react';
import { Btn } from '@/components/bits';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useApp } from '@/lib/app';
import { getMobilePlatform, isInAppBrowser } from '@/lib/install-platform';
import { trackEvent } from '@/lib/analytics';
import { clearPendingInstall, getPendingInstall, type InstallEvent } from '@/lib/install-events';

type InstallPromptProps = { placement?: 'footer' | 'app-footer' };

export function InstallPrompt({ placement = 'footer' }: InstallPromptProps = {}) {
  const { t, lang } = useApp();
  const [isAndroid, setIsAndroid] = useState(false);
  const [open, setOpen] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [installed, setInstalled] = useState(false);
  const installationTracked = useRef(false);
  const promptTracked = useRef(false);
  const instructionsTracked = useRef(new Set<string>());
  const instructions = inApp ? 'external_browser' : (!deferred || manual) ? 'android_browser_menu' : null;

  useEffect(() => {
    if (!open) {
      promptTracked.current = false;
      instructionsTracked.current.clear();
      return;
    }
    if (!isAndroid) return;
    const data = { platform: 'android', in_app_browser: inApp };
    if (!promptTracked.current) {
      promptTracked.current = true;
      trackEvent('install_prompt_shown', data);
    }
    if (instructions && !instructionsTracked.current.has(instructions)) {
      instructionsTracked.current.add(instructions);
      trackEvent('install_instructions_shown', { ...data, instruction_type: instructions });
    }
  }, [open, isAndroid, inApp, instructions]);

  useEffect(() => {
    const device = getMobilePlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    const standalone = window.matchMedia('(display-mode: standalone)');
    const isStandalone = () => standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (device !== 'android' || isStandalone()) return;
    setIsAndroid(true);
    setInApp(isInAppBrowser(navigator.userAgent));
    setDeferred(getPendingInstall());
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as InstallEvent);
    };
    const closeInstalledPrompt = () => {
      setInstalled(true);
      setOpen(false);
      setDeferred(null);
      clearPendingInstall();
    };
    const onInstalled = () => {
      // Only this browser event confirms completion. Standalone display mode
      // (especially on iOS) is not evidence of a new installation.
      if (!installationTracked.current) {
        installationTracked.current = true;
        trackEvent('install_completed', {
          platform: 'android',
          in_app_browser: isInAppBrowser(navigator.userAgent),
          source: 'appinstalled',
        });
      }
      closeInstalledPrompt();
    };
    const onDisplayChange = () => { if (isStandalone()) closeInstalledPrompt(); };
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    // Older iPhones expose the legacy MediaQueryList listener API only.
    if (standalone.addEventListener) standalone.addEventListener('change', onDisplayChange);
    else standalone.addListener(onDisplayChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      if (standalone.removeEventListener) standalone.removeEventListener('change', onDisplayChange);
      else standalone.removeListener(onDisplayChange);
    };
  }, []);

  const closePrompt = () => setOpen(false);
  const dismiss = () => {
    if (open && isAndroid) trackEvent('install_prompt_dismissed', { platform: 'android', in_app_browser: inApp });
    closePrompt();
  };
  const install = async () => {
    if (!deferred) { setManual(true); return; }
    setBusy(true);
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      trackEvent('install_browser_response', {
        platform: 'android', in_app_browser: inApp, outcome: choice.outcome,
      });
      // Acceptance is not completion, nor a dismissal of our prompt.
      if (choice.outcome === 'accepted') closePrompt();
      else setManual(true);
    } catch {
      setManual(true);
    } finally {
      // Browser install events can only be used once.
      clearPendingInstall();
      setDeferred(null);
      setBusy(false);
    }
  };

  if (!isAndroid || installed) return null;
  const action = <button
    type="button"
    onClick={() => { setManual(false); setOpen(true); }}
    aria-label={t('التثبيت على Android', 'Install on Android')}
    title={t('التثبيت على Android', 'Install on Android')}
    aria-haspopup="dialog"
    className={placement === 'app-footer'
      ? 'press inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
      : 'press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'}
    data-testid="button-install-android"
  ><Download aria-hidden="true" className="size-4 shrink-0" />{t('التثبيت على Android', 'Install on Android')}</button>;
  return <>
    {placement === 'app-footer'
      ? <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center border-t border-border bg-card/95 px-3 py-1.5 backdrop-blur shell-desktop:hidden" data-testid="android-install-footer">{action}</div>
      : <div className="mt-4 flex justify-center" data-testid="android-install-footer">{action}</div>}
    <Dialog open={open} onOpenChange={next => { if (!next) dismiss(); }}>
    <DialogContent dir={lang === 'ar' ? 'rtl' : 'ltr'} className="w-[calc(100%-2rem)] max-h-[85dvh] max-w-sm overflow-y-auto rounded-3xl border-border bg-card p-6 text-start" data-testid="install-prompt">
      <div className="flex items-center gap-3 pt-2">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={64} height={64} className="size-16 rounded-2xl" />
        <div><p className="text-xs font-bold tracking-widest text-primary">ETHIO HUDHUD</p><DialogTitle className="font-display mt-2 text-xl leading-relaxed">{t('ثبّت هدهد على Android', 'Install Hudhud on Android')}</DialogTitle></div>
      </div>
      <DialogDescription className="text-start leading-relaxed">{t('أضف هدهد إلى شاشة Android الرئيسية لاستخدامه كتطبيق.', 'Add Hudhud to your Android home screen to use it like an app.')}</DialogDescription>
      {inApp ? <div className="rounded-2xl bg-secondary p-4 text-sm leading-relaxed">
        <Smartphone className="mb-2 size-5 text-primary" />
        {t('افتح هذه الصفحة في Chrome أو متصفح Android من قائمة التطبيق، ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 'Open this page in Chrome or your Android browser menu, then choose “Install app” or “Add to Home screen”.')}
      </div> : (!deferred || manual) ? <div className="rounded-2xl bg-secondary p-4 text-sm leading-relaxed">
        <EllipsisVertical className="mb-2 size-5 text-primary" />
        {t('افتح قائمة المتصفح ⋮ ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، جرّب Chrome.', 'Open the browser menu ⋮ and choose “Install app” or “Add to Home screen”. If the option is missing, try Chrome.')}
      </div> : null}
      <p className="text-xs leading-relaxed text-muted-foreground">{t('مجاني · لا يحتاج متجر تطبيقات · يتطلب اتصالاً بالإنترنت للتعلّم وحفظ التقدّم.', 'Free · No app store needed · Learning and saved progress require an internet connection.')}</p>
      <div className="flex flex-col gap-3">
        {deferred && !inApp && <Btn onClick={() => void install()} disabled={busy} data-testid="button-install-app"><Download className="size-4" />{busy ? t('جارٍ فتح التثبيت…', 'Opening installation…') : t('التثبيت على Android', 'Install on Android')}</Btn>}
        <Btn variant="ghost" onClick={dismiss} data-testid="button-install-later">{t('ليس الآن', 'Not now')}</Btn>
      </div>
    </DialogContent>
  </Dialog>
  </>;
}
