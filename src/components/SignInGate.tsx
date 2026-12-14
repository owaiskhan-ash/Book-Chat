interface SignInGateProps {
  isBuyerInvite: boolean;
  signingIn: boolean;
  error: string | null;
  onSignIn: () => void;
}

export function SignInGate({
  isBuyerInvite,
  signingIn,
  error,
  onSignIn,
}: SignInGateProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#18181B]">
      <header className="h-14 sm:h-16 border-b border-zinc-200/80 bg-[#FBFBFB]/92">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-8 px-4 sm:px-8">
          <span className="font-display text-xl sm:text-2xl font-medium tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
            Aire
          </span>
          <span className="text-xs text-zinc-500 whitespace-nowrap">
            {isBuyerInvite ? 'Buyer invite' : 'Live drops'}
          </span>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-10 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-xs text-zinc-500">
          Live product chat · First buyer claims each piece
        </p>
        <h1 className="mt-4 font-display text-3xl sm:text-4xl font-medium tracking-tight text-zinc-900 text-balance">
          {isBuyerInvite
            ? 'Join the live drop room'
            : 'Post products live, claim in one click'}
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-zinc-600">
          {isBuyerInvite
            ? 'Sign in with Google to chat live and claim available pieces. All drops and receipts stay synced across devices.'
            : 'Sign in with Google to open your live drop room. Products, chat messages, and first-buyer claims stay synced in real time.'}
        </p>

        <div className="mt-8">
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-11 rounded-lg bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {signingIn ? 'Connecting with Google...' : 'Continue with Google'}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 max-w-sm text-sm text-red-700">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
