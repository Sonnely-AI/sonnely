lemma lawSuspendLeavesReinstatable_ensures(a: Registry, by_: string, id: string, at: int)
  ensures (lawSuspendLeavesReinstatable(a, by_, id, at) == true)
{
  if canSuspend(a, by_, id) {
    var s := suspend(a, by_, id, at);
    var r :| r in a.records && r.id == id && r.status.Active?;
    var i :| 0 <= i < |a.records| && a.records[i] == r;
    assert s.records[i] == r.(status := Status.Suspended);
    assert s.records[i].id == id && s.records[i].status.Suspended?;
    assert s.records[i] in s.records;
    assert s.ops == a.ops;
    assert isOperator(s, by_);
    assert canReinstate(s, by_, id);
  }
}

lemma AdministratorIsListed(d: app__admin__operators_Directory, wallet: string)
  requires app__admin__operators_roleOf(d, wallet) == "admin"
  ensures app__admin__operators_isOperator(d, wallet)
{
  var listed := ProofLib.Filter((o: app__admin__operators_Operator) => (o.wallet == wallet), d.roster);
  assert |listed| > 0;
  var operator := listed[0];
  assert operator in listed;
  ProofLib.FilterMember((o: app__admin__operators_Operator) => (o.wallet == wallet), d.roster, operator);
}

lemma grant_ensures(a: Registry, by_: string, wallet: string, role: app__admin__operators_Role, at: int)
  ensures (inv(a) ==> canGrant(a, by_, wallet, role) ==> alwaysUsageIsNotNegative(grant(a, by_, wallet, role, at)))
  ensures (inv(a) ==> canGrant(a, by_, wallet, role) ==> stepPrivilegedChangesAreAudited(a, "grant", grant(a, by_, wallet, role, at)))
{
  if inv(a) && canGrant(a, by_, wallet, role) && |a.ops.roster| > 0 {
    AdministratorIsListed(a.ops, by_);
  }
}

lemma revoke_ensures(a: Registry, by_: string, wallet: string, at: int)
  ensures (inv(a) ==> canRevoke(a, by_, wallet) ==> alwaysUsageIsNotNegative(revoke(a, by_, wallet, at)))
  ensures (inv(a) ==> canRevoke(a, by_, wallet) ==> stepPrivilegedChangesAreAudited(a, "revoke", revoke(a, by_, wallet, at)))
{
  if inv(a) && canRevoke(a, by_, wallet) {
    AdministratorIsListed(a.ops, by_);
  }
}
