import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  // عمداً undefined لا قراءة فعلية من window عند أول عرض: التصيير على
  // الخادم لا يملك window فينتج false دائماً، فلو العميل قرأ القيمة
  // الحقيقية في نفس اللحظة (لعرض أضيق من 768px) يختلف أول تصيير للعميل
  // عن HTML الخادم — وهذا بالضبط ما يكتشفه React كـ hydration mismatch
  // (لُوحظ فعلياً أثناء الاختبار: كسر شجرة SidebarProvider بالكامل).
  // الإصلاح القياسي هو "false لأول تصيير على الطرفين، ثم القيمة الحقيقية
  // بعد التركيب" — وهو ما يفرض ضبط الحالة هنا داخل الـ effect عمداً.
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener("change", onChange)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- مطلوب لتفادي hydration mismatch، انظر التعليق أعلاه
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return !!isMobile
}
