"""Run FEM_EXPORT=out node tests/anatomy-fem.test.js after creating out/.
Then run python tests/anatomy_fem_reference.py out/16.json (NumPy and SciPy).
Independent assembly from coordinates, connectivity, material and boundary data.
"""
import json
import sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

with open(sys.argv[1]) as file:
    data = json.load(file)
x = np.array(data['x'])
n = len(x) // 3
tet = np.array(data['cells']).reshape(-1, 4)
E, nu = data['E'], data['nu']
mu = E / (2*(1+nu))
la = E*nu / ((1+nu)*(1-2*nu))
D = np.diag([2*mu]*3 + [mu]*3)
D[:3, :3] += la
A = np.ones((len(tet), 4, 4))
A[:, :, 1:] = x[tet]
vol = np.linalg.det(A) / 6
assert vol.min() > 0
gx, gy, gz = np.linalg.inv(A)[:, 1:, :].transpose(1, 0, 2)
B = np.zeros((len(tet), 6, 12))
B[:, 0, 0::3], B[:, 1, 1::3], B[:, 2, 2::3] = gx, gy, gz
B[:, 3, 0::3], B[:, 3, 1::3] = gy, gx
B[:, 4, 1::3], B[:, 4, 2::3] = gz, gy
B[:, 5, 2::3], B[:, 5, 0::3] = gx, gz
km = B.transpose(0, 2, 1) @ D @ B * vol[:, None, None]
dofs = (tet[:, :, None]*3 + np.arange(3)).reshape(-1, 12)
row, col = np.broadcast_arrays(dofs[:, :, None], dofs[:, None, :])
K = coo_matrix((km.ravel(), (row.ravel(), col.ravel())), shape=(9*n, 9*n)).tocsc()
U = np.zeros((9*n, 6))
U[:3*n, :3] = np.tile(np.eye(3), (n, 1))
for i in range(3):
    U[:3*n, 3+i] = np.cross(np.eye(3)[i], x[:n]).ravel()/10
free = slice(3*n, 6*n)
U[free] = spsolve(K[free, free], -(K[free] @ U))
condensed = U.T @ (K @ U)
u = U @ data['q']
stress = (D @ B @ u[dofs, None]).ravel()
for label, actual, reference, tol in (
        ('K/E', condensed.ravel()/E, data['K'], 2.e-7),
        ('u_mm', u, data['u'], 1.e-7),
        ('stress_MPa', stress, data['stress'], 1.e-6)):
    err = np.abs(actual - reference).max()
    print(label, 'max_abs_error', err)
    assert err < tol
print(n*9, 'scalar DOF,', len(tet), 'positive tetrahedra')
