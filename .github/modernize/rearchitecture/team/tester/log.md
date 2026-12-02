## [t1] Protected existing writing and citation-review behavior
- Codebase/domain discoveries: The baseline backend uses Flask's in-process test client and `unittest`; three processing passes yield named outputs, and citation-needs review is a separate opt-in generation call. Frontend uses Create React App/Jest with React Testing Library already declared in package dependencies.
- Wrong assumptions and corrections: Stage prompt text differs by pass, so preservation assertions must target the shared preservation instruction rather than the first-stage-only wording. The same stage output appears in both the final result and stage list, so UI assertions should allow repeated text.
- Debugging dead-ends and what actually worked: Early test failures were test assertions, not product defects; align them with the current API/prompt/UI behavior and rerun the complete backend and frontend suites.
- Techniques/patterns worth reusing: Mock the model-generation boundary for deterministic coverage without paid API calls; use Flask route tests for HTTP compatibility and React Testing Library to verify UI payload defaults and advisory labels.
- Learnings consumed: [(none)]
