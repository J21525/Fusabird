import { formatNumber } from '../i18n/index.js';

// 215 -> "3:35"
export const formatTime = (seconds) => {
  const safe = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

// 3290 -> "54 min 50 s"
export const formatDuration = (seconds) => {
  const total = Math.round(Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${minutes} min ${total % 60} s`;
};

// 364000000 -> "347.1 MiB"
export const formatBytes = (bytes) => {
  const mebibytes = (Number(bytes) || 0) / 1048576;
  if (mebibytes >= 1024) return `${formatNumber(mebibytes / 1024, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GiB`;
  return `${formatNumber(mebibytes, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MiB`;
};
