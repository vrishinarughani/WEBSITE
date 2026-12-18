(() => {
const cursor=document.getElementById('cursor'),ring=document.getElementById('cursorRing');
const hasTouchInput=('ontouchstart' in window)||navigator.maxTouchPoints>0;
if(hasTouchInput)document.documentElement.classList.add('has-touch-input');
const compactViewport=window.matchMedia('(max-width: 900px)').matches;
const cursorMotionAllowed=cursor&&ring&&!hasTouchInput&&!compactViewport&&window.matchMedia('(hover: hover) and (pointer: fine)').matches&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if(cursorMotionAllowed){let mx=0,my=0,rx=0,ry=0;document.addEventListener('mousemove',e=>{mx=e.clientX;my=e.clientY;cursor.style.left=mx+'px';cursor.style.top=my+'px';});(function anim(){rx+=(mx-rx)*0.12;ry+=(my-ry)*0.12;ring.style.left=rx+'px';ring.style.top=ry+'px';requestAnimationFrame(anim);})();}
})();
(() => {
  const trigger = document.getElementById("hamburger");
  const menu = document.getElementById("mobileMenu");
  if (!trigger || !menu) return;
  const closeButton = menu.querySelector(".mobile-menu-close");
  const firstLink = menu.querySelector(".mobile-menu-links a");
  const focusable = () => [...menu.querySelectorAll('a[href], button:not([disabled])')];
  let previousOverflow = "";
  let inertStates = new Map();
  const setBackgroundInert = (inert) => {
    if (inert) {
      inertStates = new Map();
      [...document.body.children].filter((element) => element !== menu).forEach((element) => {
        inertStates.set(element, element.inert);
        element.inert = true;
      });
    } else {
      inertStates.forEach((wasInert, element) => { element.inert = wasInert; });
      inertStates.clear();
    }
  };
  const setOpen = (open, restoreFocus = true) => {
    trigger.setAttribute("aria-expanded", String(open));
    trigger.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    menu.setAttribute("aria-hidden", String(!open));
    menu.classList.toggle("open", open);
    if (open) previousOverflow = document.body.style.overflow;
    menu.inert = !open;
    document.body.style.overflow = open ? "hidden" : previousOverflow;
    setBackgroundInert(open);
    if (open) {
      firstLink?.focus();
    } else if (restoreFocus) {
      trigger.focus();
    }
  };
  trigger.addEventListener("click", () => setOpen(trigger.getAttribute("aria-expanded") !== "true"));
  closeButton?.addEventListener("click", () => setOpen(false));
  menu.addEventListener("click", (event) => {
    if (event.target === menu) setOpen(false);
    if (event.target.closest(".mobile-menu-links a")) setOpen(false, false);
  });
  document.addEventListener("keydown", (event) => {
    if (trigger.getAttribute("aria-expanded") !== "true") return;
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "Tab") {
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900 && trigger.getAttribute("aria-expanded") === "true") setOpen(false, false);
  });
})();
