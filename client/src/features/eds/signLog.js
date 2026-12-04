// Сбор сведений об ошибке подписи для журнала админа (eds/logs).
// Всё делается «по возможности»: сбой сбора не должен мешать пользователю.
// PIN, подпись и данные документа сюда не попадают.

const RUTOKEN_INFO_KEYS = [
  "TOKEN_INFO_MODEL",
  "TOKEN_INFO_DEVICE_TYPE",
  "TOKEN_INFO_SERIAL",
  "TOKEN_INFO_LABEL",
  "TOKEN_INFO_READER",
  "TOKEN_INFO_FORMATS",
  "TOKEN_INFO_FEATURES",
  "TOKEN_INFO_IS_LOGGED_IN",
];

const withTimeout = (promise, ms = 1500) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);

const errorMessage = (error) =>
  String(error?.data?.message || error?.message || error || "Неизвестная ошибка");

const errorCode = (error) => {
  const raw = error?.code ?? error?.message ?? error;
  return raw == null ? undefined : String(raw).slice(0, 100);
};

// Модель, серийный номер и прочее о Рутокене + версия плагина.
export async function rutokenDeviceInfo(plugin, device) {
  const info = { id: device };
  if (!plugin) return info;
  try {
    info.pluginVersion = plugin.version ?? undefined;
  } catch (e) {
    // нет версии
  }
  if (device === undefined || device === null) return info;
  for (const key of RUTOKEN_INFO_KEYS) {
    if (plugin[key] === undefined) continue;
    try {
      info[key.replace("TOKEN_INFO_", "").toLowerCase()] = await withTimeout(
        plugin.getDeviceInfo(device, plugin[key])
      );
    } catch (e) {
      // поле не поддерживается моделью
    }
  }
  return info;
}

// Издатель и срок действия сертификата Рутокена (просрочка — частая причина).
export async function rutokenCertInfo(plugin, device, certData) {
  if (!certData) return undefined;
  const { cert: certId, ...subject } = certData;
  const result = { ...subject, certId };
  if (!plugin || device == null || !certId) return result;
  try {
    const parsed = await withTimeout(plugin.parseCertificate(device, certId));
    const issuer = (parsed?.issuer || []).reduce((acc, item) => {
      acc[item.rdn] = item.value;
      return acc;
    }, {});
    result.issuer = issuer.commonName || issuer.organizationName || issuer;
    result.serialNumberCert = parsed?.serialNumber;
    result.validNotBefore = parsed?.validNotBefore;
    result.validNotAfter = parsed?.validNotAfter;
  } catch (e) {
    // не смогли разобрать — оставляем поля subject
  }
  return result;
}

export function rutokenErrorName(plugin, error) {
  const code = parseInt(error?.message ?? error, 10);
  if (Number.isNaN(code)) return undefined;
  const codes = plugin?.errorCodes || {};
  return Object.keys(codes).find((key) => codes[key] === code);
}

// Тело запроса для eds/logs.
export function buildSignLog({
  tokenKind,
  stage,
  reportId,
  error,
  message,
  cert,
  device,
  details,
}) {
  return {
    tokenKind,
    stage,
    reportId,
    message: message || errorMessage(error),
    errorCode: errorCode(error),
    cert,
    device,
    details: {
      ...details,
      url: window.location.pathname,
      language: navigator.language,
      platform: navigator.userAgentData?.platform || navigator.platform,
      stack: error?.stack ? String(error.stack).slice(0, 2000) : undefined,
    },
  };
}
