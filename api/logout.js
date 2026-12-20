import { requireLogin, authLogout } from '../lib/auth.js'
import { route, allowMethods, sendJson } from '../lib/http.js'

export default route(async (req, res) => {
  allowMethods(req, ['POST'])
  await requireLogin(req)
  authLogout(req, res)
  sendJson(res, 200, { message: 'Logout successful' })
})
