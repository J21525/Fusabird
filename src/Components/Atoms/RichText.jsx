import { Fragment } from 'react';

// A text with elements in the place of its {placeholders}, so each language can order them its own way
function RichText({ text, values }) {
  return text.split(/\{(\w+)\}/).map((part, index) => <Fragment key={index}>{index % 2 === 1 ? values[part] : part}</Fragment>);
}

export default RichText;
