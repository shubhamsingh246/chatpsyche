import { useState, type FormEvent } from 'react';
import { KeyRound, Lock, ShieldAlert, X } from 'lucide-react';

interface PasscodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlock: (code: string) => Promise<boolean>;
  initialCode?: string;
}

export function PasscodeModal({
  isOpen,
  onClose,
  onUnlock,
  initialCode = '',
}: PasscodeModalProps) {
  const [code, setCode] = useState(initialCode);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setError('Enter the access passcode.');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const ok = await onUnlock(code.trim());
      if (ok) {
        onClose();
      } else {
        setError('Incorrect passcode.');
      }
    } catch {
      setError('Unable to verify passcode.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/35 p-4 backdrop-blur-xs">
      <div className="paper-sheet w-full max-w-md rounded-2xl p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#161614]">
                Passcode Required
              </h2>
              <p className="text-xs text-[#5A5952]">
                Local charts stay open; AI requires the host code.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-[#78766E] hover:bg-[#F2F0EA] hover:text-[#161614]"
            aria-label="Close passcode dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="access-code-input"
              className="mb-1.5 block text-xs font-medium text-[#5A5952]"
            >
              Passcode
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78766E]" />
              <input
                id="access-code-input"
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter code..."
                autoFocus
                className="w-full rounded-xl border border-[#D4D1C7] bg-[#F8F7F4] py-2.5 pr-3 pl-9 text-sm text-[#161614] placeholder-[#78766E] focus:border-[#175943] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-[#5A5952] hover:bg-[#F2F0EA] hover:text-[#161614]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking}
              className="cursor-pointer rounded-lg bg-[#175943] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#114433] disabled:opacity-50"
            >
              {checking ? 'Verifying...' : 'Unlock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
