// Voidlight Prospector: keyboard and mouse input, read once per frame.
export function createInput() {
  const keys = new Set();
  const input = { up: false, down: false, left: false, right: false, brake: false, survey: false };
  let clicked = false;

  function refresh() {
    input.up = keys.has('KeyW') || keys.has('ArrowUp');
    input.down = keys.has('KeyS') || keys.has('ArrowDown');
    input.left = keys.has('KeyA') || keys.has('ArrowLeft');
    input.right = keys.has('KeyD') || keys.has('ArrowRight');
    input.brake = keys.has('Space');
    input.survey = keys.has('KeyE');
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys.add(e.code);
      refresh();
    });
    window.addEventListener('keyup', (e) => {
      keys.delete(e.code);
      refresh();
    });
    window.addEventListener('blur', () => {
      keys.clear();
      refresh();
    });
    window.addEventListener('mousedown', () => { clicked = true; });
  }

  return {
    input,
    wasClicked() {
      const c = clicked;
      clicked = false;
      return c;
    },
    isDown(code) {
      return keys.has(code);
    },
  };
}
