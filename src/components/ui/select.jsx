import {
  Children,
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";

const SelectContext = createContext(null);

function getTextContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getTextContent).join("");
  if (isValidElement(node)) return getTextContent(node.props.children);
  return "";
}

function findSelectedLabel(children, value) {
  let selectedLabel = "";

  Children.forEach(children, (child) => {
    if (!isValidElement(child) || selectedLabel) return;

    if (child.props?.value !== undefined && String(child.props.value) === String(value)) {
      selectedLabel = getTextContent(child.props.children);
      return;
    }

    if (child.props?.children) {
      const nestedLabel = findSelectedLabel(child.props.children, value);
      if (nestedLabel) selectedLabel = nestedLabel;
    }
  });

  return selectedLabel;
}

const Select = forwardRef(function Select(
  { children, value = "", onValueChange, disabled = false, className = "", ...props },
  ref
) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event) => {
      if (containerRef.current && containerRef.current.contains(event.target)) return;
      if (contentRef.current && contentRef.current.contains(event.target)) return;
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const selectedLabel = useMemo(() => findSelectedLabel(children, value), [children, value]);

  return (
    <SelectContext.Provider
      value={{
        value,
        open,
        setOpen,
        disabled,
        onValueChange,
        selectedLabel,
        triggerRef,
        contentRef,
      }}
    >
      <div ref={ref} className={`relative w-full ${className}`} {...props}>
        <div ref={containerRef} className="relative w-full">
          {children}
        </div>
      </div>
    </SelectContext.Provider>
  );
});

function SelectTrigger({ children, disabled, className = "", ...props }) {
  const select = useContext(SelectContext);
  const isDisabled = disabled ?? select?.disabled;
  return (
    <button
      type="button"
      ref={select?.triggerRef}
      disabled={isDisabled}
      onClick={() => {
        if (isDisabled) return;
        select?.setOpen((prev) => !prev);
      }}
      aria-expanded={Boolean(select?.open)}
      className={`flex h-10 w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/60 focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      <span className="flex-1 min-w-0 flex items-center gap-2">{children}</span>
      <ChevronDown size={18} className={`ml-2 shrink-0 transition-transform duration-200 ${select?.open ? "rotate-180" : "rotate-0"} text-muted-foreground`} />
    </button>
  );
}

function SelectValue({ placeholder }) {
  const select = useContext(SelectContext);
  const content = select?.selectedLabel || placeholder;

  return (
    <span
      title={typeof content === "string" ? content : undefined}
      className={`min-w-0 flex-1 truncate text-left ${select?.selectedLabel ? "text-foreground" : "text-muted-foreground"}`}
    >
      {content}
    </span>
  );
}

function SelectContent({ children }) {
  const select = useContext(SelectContext);
  const [popupStyle, setPopupStyle] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    if (!select?.open) return undefined;

    const trigger = select?.triggerRef?.current;
    if (!trigger) return undefined;

    const updatePosition = () => {
      const rect = trigger.getBoundingClientRect();
      const triggerWidth = rect.width;
      const modalContainer = trigger.closest('[role="dialog"]');
      const boundRect = modalContainer
        ? modalContainer.getBoundingClientRect()
        : { left: 8, right: window.innerWidth - 8 };

      const maxContainerWidth = Math.max(200, boundRect.right - boundRect.left - 16);
      const popupWidth = Math.min(Math.max(triggerWidth, 200), maxContainerWidth);
      const maxHeight = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openAbove = spaceBelow < maxHeight && spaceAbove > spaceBelow;

      let left = rect.left;
      if (left + popupWidth > boundRect.right - 8) {
        left = Math.max(boundRect.left + 8, rect.right - popupWidth);
      }
      left = Math.max(8, Math.min(left, window.innerWidth - popupWidth - 8));

      const style = {
        position: "fixed",
        left,
        width: popupWidth,
        minWidth: Math.min(triggerWidth, maxContainerWidth),
        maxWidth: "calc(100vw - 16px)",
        zIndex: 99999,
      };
      if (openAbove) {
        style.bottom = window.innerHeight - rect.top + 4;
      } else {
        style.top = rect.bottom + 4;
      }
      setPopupStyle(style);
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [select?.open, select?.triggerRef]);

  if (!select?.open) return null;

  const items = Children.map(children, (child) => {
    if (!isValidElement(child)) return child;

    const itemValue = child.props?.value;
    const isSelected = String(itemValue) === String(select.value);

    return cloneElement(child, {
      onClick: () => {
        select.onValueChange?.(String(itemValue));
        select.setOpen(false);
      },
      selected: isSelected,
    });
  });

  return (
    createPortal(
      <div
        ref={select.contentRef}
        className="fixed z-[9999] overflow-hidden rounded-md border border-border bg-card shadow-2xl backdrop-blur-none"
        style={{ ...popupStyle, backgroundColor: "hsl(var(--card))" }}
      >
        <div className="max-h-72 overflow-y-auto overflow-x-hidden p-1.5 space-y-0.5">{items}</div>
      </div>,
      document.body
    )
  );
}

function SelectItem({ value, children, onClick, selected = false }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={`flex w-full items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer ${selected ? "bg-primary/15 text-primary font-medium" : "text-foreground hover:bg-muted/80"}`}
      onClick={() => onClick?.(value)}
    >
      <span className="min-w-0 flex-1 whitespace-normal text-left leading-snug break-words">{children}</span>
      {selected && <Check size={16} className="shrink-0 text-primary ml-1.5" />}
    </button>
  );
}

export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem };
