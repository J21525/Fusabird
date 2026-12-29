// Scrolls only the given container (scrollIntoView could also move its ancestors and shift the whole screen).
export const scrollElementInContainer = (container, element, { center = true, smooth = true } = {}) => {
  if (!container || !element) return;
  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  const offset = elementRect.top - containerRect.top + container.scrollTop;
  const top = center ? offset - container.clientHeight / 2 + elementRect.height / 2 : offset;
  container.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
};
