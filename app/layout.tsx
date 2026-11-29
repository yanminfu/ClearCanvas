import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'ClearCanvas · 图片去水印',description:'简洁、专注的图片修复工作台。涂抹、修复、对比，以原始尺寸导出。'};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="zh-CN"><body>{children}</body></html>}
