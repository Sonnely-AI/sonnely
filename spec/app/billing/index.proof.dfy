lemma bindProviderRequest_ensures(s: ProviderReconciliation, reference: string, inferenceId: string)
  ensures (inv(s) ==> canBindProviderRequest(s, reference, inferenceId) ==> alwaysReportNamesABinding(bindProviderRequest(s, reference, inferenceId)))
  ensures (inv(s) ==> canBindProviderRequest(s, reference, inferenceId) ==> stepProviderEvidenceIsKept(s, bindProviderRequest(s, reference, inferenceId)))
{
  if inv(s) && canBindProviderRequest(s, reference, inferenceId) {
    var after := bindProviderRequest(s, reference, inferenceId);
    forall binding | binding in s.bindings
      ensures hasProviderBinding(after, binding.reference, binding.inferenceId)
    {
      assert binding in after.bindings;
    }
    forall cost | cost in s.costs
      ensures hasProviderCost(after, cost.inferenceId, cost.nanoUsd)
    {
      assert cost in after.costs;
    }
    assert stepProviderEvidenceIsKept(s, after);
  }
}

lemma recordProviderCost_ensures(s: ProviderReconciliation, inferenceId: string, nanoUsd: int)
  ensures (inv(s) ==> canRecordProviderCost(s, inferenceId, nanoUsd) ==> alwaysReportNamesABinding(recordProviderCost(s, inferenceId, nanoUsd)))
  ensures (inv(s) ==> canRecordProviderCost(s, inferenceId, nanoUsd) ==> stepProviderEvidenceIsKept(s, recordProviderCost(s, inferenceId, nanoUsd)))
{
  if inv(s) && canRecordProviderCost(s, inferenceId, nanoUsd) {
    var after := recordProviderCost(s, inferenceId, nanoUsd);
    forall binding | binding in s.bindings
      ensures hasProviderBinding(after, binding.reference, binding.inferenceId)
    {
      assert binding in after.bindings;
    }
    forall cost | cost in s.costs
      ensures hasProviderCost(after, cost.inferenceId, cost.nanoUsd)
    {
      assert cost in after.costs;
    }
    assert stepProviderEvidenceIsKept(s, after);
  }
}
