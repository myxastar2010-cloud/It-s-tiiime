import { QRCodeSVG } from 'qrcode.react';
import { Copy } from 'lucide-react';
import { GlassModal } from './GlassModal';

interface QrModalProps {
  open: boolean;
  code: string;
  inviteUrl: string;
  onCopyLink: () => void;
  onClose: () => void;
}

export function QrModal({ open, code, inviteUrl, onCopyLink, onClose }: QrModalProps) {
  return (
    <GlassModal
      open={open}
      title={`Код комнаты ${code}`}
      subtitle="Отсканируйте камерой телефона, чтобы перейти к входу."
      maxWidthClass="max-w-sm"
      onClose={onClose}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="p-4 rounded-2xl bg-[#F5F5F7] shadow-lg">
          <QRCodeSVG value={inviteUrl} size={200} bgColor="#F5F5F7" fgColor="#0A0C10" level="M" />
        </div>

        <p className="text-xs font-medium text-[var(--text-secondary)] text-center break-all px-2 tabular-nums">
          {inviteUrl}
        </p>

        <button
          type="button"
          onClick={onCopyLink}
          className="w-full min-h-[46px] rounded-full font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          style={{
            backgroundColor: 'var(--btn-primary-bg)',
            color: 'var(--btn-primary-text)',
          }}
        >
          <Copy className="w-4 h-4" aria-hidden="true" />
          <span>Скопировать ссылку</span>
        </button>
      </div>
    </GlassModal>
  );
}
