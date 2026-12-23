// The example we can solve by hand. Everything is on one straight road:
//
//   D --- C ------ SHOP ------ A --- B
//  -7    -5         0          5     7     (minutes from the shop)
export const [A, B, C, D] = [1, 2, 3, 4];

export function smallProblem({ bagLimit = 2, deadlines = {} } = {}) {
  const positions = [0, 5, 7, -5, -7];
  return {
    orders: [null, A, B, C, D].map((order) =>
      order && { id: 'ABCD'[order - 1], size: 1, deadline: deadlines[order] ?? 100 }),
    riders: [{ id: 'Ravi', bagLimit }, { id: 'Sam', bagLimit }],
    serviceMinutes: 0,
    travel: positions.map((from) => positions.map((to) => Math.abs(from - to))),
  };
}
