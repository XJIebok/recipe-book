import AccountProfile, { type AccountTab } from "./_components/AccountProfile";
export default async function AccountPage({searchParams}:{searchParams:Promise<{tab?:string|string[]}>}) {
  const {tab}=await searchParams;
  const selected:AccountTab=tab==="favorites"||tab==="drafts"?tab:"mine";
  return <AccountProfile tab={selected}/>;
}
