export interface DependencyNode {
  entityType: string;
  parents: string[];
}

// Master execution dependency graph
const dependencyGraph: DependencyNode[] = [
  { entityType: "Client", parents: [] },
  { entityType: "Policy", parents: ["Client"] },
  { entityType: "Claim", parents: ["Policy", "Client"] },
  { entityType: "Commission", parents: ["Policy"] },
  { entityType: "Transaction", parents: ["Policy"] },
];

export function buildExecutionPlan(includedEntities: string[]): string[] {
  // Sort included entities based on their dependency graph order
  const order: Record<string, number> = {};
  
  // Topological sort approximation based on predefined graph
  let index = 0;
  for (const node of dependencyGraph) {
    order[node.entityType] = index++;
  }
  
  return [...includedEntities].sort((a, b) => {
    const aOrder = order[a] ?? 99;
    const bOrder = order[b] ?? 99;
    return aOrder - bOrder;
  });
}

export function checkDependencies(includedEntities: string[]): Record<string, string[]> {
  const warnings: Record<string, string[]> = {};
  
  for (const entity of includedEntities) {
    const node = dependencyGraph.find(n => n.entityType === entity);
    if (node) {
      const missingParents = node.parents.filter(p => !includedEntities.includes(p));
      if (missingParents.length > 0) {
        warnings[entity] = missingParents;
      }
    }
  }
  
  return warnings;
}
