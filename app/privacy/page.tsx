import Link from "next/link";
import { link, Part, Shell } from "@/components/pages/Shell";
import { seo } from "@/lib/pages";

export const metadata = seo("/privacy", "Privacy policy", "What Macro Atlas keeps, what it sends and to whom, and how to delete it. No account, no ads and no sale of data.");

const Text = ({ children }: { children: React.ReactNode }) => <div className="max-w-2xl space-y-3 text-[15px] leading-relaxed">{children}</div>;
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className={link} href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function Page() {
  return (
    <Shell title="Privacy policy" trail={[["/privacy", "Privacy"]]} lead={<p>Last changed January 1, 2027. You can use Macro Atlas without an account. We show no ads and do not sell your data.</p>}>
      <Part title="Kept on your device"><Text>
        <p>Your alerts, saved views, favorite measures and settings are stored in your own browser. So is everything you enter in My portfolio, including files you import: it stays on this device, is never sent to us, and can be deleted there with one button. Clearing this site&rsquo;s data in your browser deletes them.</p>
      </Text></Part>
      <Part title="Phone alerts"><Text>
        <p>If you turn on phone alerts, our database keeps the alerts you set, the notification address and keys your browser gave us, and when your device last checked in. It holds no name, email or phone number.</p>
        <p>Turning alerts off deletes this record. It is also deleted when your browser&rsquo;s notification service tells us the address no longer works, or when your device has not checked in for 180 days. To stop abuse, a scrambled form of your internet address is kept for one hour.</p>
        <p>The database is run by <Out href="https://upstash.com">Upstash</Out>. Notifications travel through your browser maker&rsquo;s service, such as Apple&rsquo;s or Google&rsquo;s.</p>
      </Text></Part>
      <Part title="Agents"><Text>
        <p>If you ask an AI agent a question, your question, the conversation so far, the place you have open and your practice trade are sent to <Out href="https://www.anthropic.com/legal/privacy">Anthropic</Out>, which writes the answer. We do not store the conversation. Please don&rsquo;t type private details into it.</p>
      </Text></Part>
      <Part title="Visits"><Text>
        <p>The site runs on <Out href="https://vercel.com/legal/privacy-policy">Vercel</Out>, which handles internet addresses and technical logs to deliver the pages. Vercel Web Analytics counts visits without cookies, with details such as the page, country and device type.</p>
      </Text></Part>
      <Part title="Maps and charts from others"><Text>
        <p>Your browser loads map pictures straight from EOX, NASA, the US Geological Survey and Amazon Web Services. If Google 3D cities are on, they come from Google. Charts in Markets come from <Out href="https://www.tradingview.com/privacy-policy/">TradingView</Out> when you open them. Each of these companies sees your internet address, and their own privacy policies apply.</p>
      </Text></Part>
      <Part title="Your choices"><Text>
        <p>Turn alerts off with the bell to delete them from our database. For any other question or request about your data, use the <Link className={link} href="/support">support page</Link>.</p>
        <p>If this policy changes, the new version and its date will appear here.</p>
      </Text></Part>
    </Shell>
  );
}
