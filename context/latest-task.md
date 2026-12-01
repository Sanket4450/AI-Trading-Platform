## Implementation Plan

Task: Do the code refactoring as described

### Description

- Move all constants/objects into only constant files grouped by logical modules
  - No constant should be defined into a component/service file
  - All of them should live within packages (think extra on how to show the constants within files grouped by logical modules) meaning a constant file live within packages can be used by all apps (api, web, worker) meaning the constants should be defined within packages as a single source of truths
- Move all types/interfaces into only .type.ts files grouped by logical modules
  - No interface or custom type should be defined into a component/service file
  - All of them should live within packages (think extra on how to show the types within files grouped by logical modules) meaning a type file live within packages can be used by all apps (api, web, worker) meaning the types should be defined within packages as a single source of truths
- There should be one constant object which will hold all env variables and the env variable should be referenced from that object instead of process.env -> that will act as a centralized source of truth for all env variables

- The rule applies to all the apps as well as packages, where constants/objects/types/interfaces are present

### Context

- 

### Constraints

- Before deciding on the final structure of the constants and types, finalize things first before implementation
- Make sure no single file is escaped from this and you may also need to merge some of the constants/types/interfaces files into a single file if they are small and related to each other
- Do not forget to reference the correct file when moving the constants/types/interfaces to a new file, otherwise it will break the code
- Apply the necessary changes to the agent file as well so that future code can be written in a way that it is easy to follow the new structure and rules
