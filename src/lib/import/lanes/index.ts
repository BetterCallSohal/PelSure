import { registerLane, setLaneInitializer } from "../core/registry";
import { clientLane } from "./clientLane";
import { policyLane } from "./policyLane";
import { ClaimLane } from "./claimLane";
import { CommissionLane } from "./commissionLane";
import { TransactionLane } from "./transactionLane";

let lanesInitialized = false;

export function initializeMigrationLanes() {
  if (lanesInitialized) return;
  lanesInitialized = true;
  registerLane(clientLane);
  registerLane(policyLane);
  registerLane(ClaimLane);
  registerLane(CommissionLane);
  registerLane(TransactionLane);
}

// Hook up fallback initializer into registry and auto-run on module load
setLaneInitializer(initializeMigrationLanes);
initializeMigrationLanes();
