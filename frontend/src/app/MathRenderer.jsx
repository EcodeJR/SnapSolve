import PropTypes from 'prop-types';
import Markdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
export default function MathRenderer({ children }) {
  return (
    <div className="math-content">
      <Markdown
        disallowedElements={['img']}
        skipHtml
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, trust: false }]]}
      >
        {String(children || '')}
      </Markdown>
    </div>
  );
}
MathRenderer.propTypes = { children: PropTypes.node };
