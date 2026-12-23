export const $ = id => document.getElementById(id);

export function el(tag, text, properties = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  Object.assign(node, properties);
  return node;
}

export function svg(name, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  return node;
}

export const isSmall = () => window.innerWidth < 860;
