import Markdown from 'react-markdown';
import type { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const SAFE_MARKDOWN_COMPONENTS: Components = {
  table: ({ children }) => (
    <div className="my-4 w-full max-w-full overflow-x-auto rounded-lg border border-[#DCD8CC]">
      <table className="my-0! w-full min-w-[360px]">{children}</table>
    </div>
  ),
  pre: ({ children }) => (
    <pre className="my-3 w-full max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-[#DCD8CC] bg-[#ECE9E0] p-3 text-xs text-[#161614]">
      {children}
    </pre>
  ),
};

export function SafeMarkdown({ content }: { content: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={SAFE_MARKDOWN_COMPONENTS}>
      {content}
    </Markdown>
  );
}
