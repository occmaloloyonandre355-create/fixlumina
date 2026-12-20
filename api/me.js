import { authUser } from '../lib/auth.js'
import { route, allowMethods, sendJson, HttpError } from '../lib/http.js'

export default route(async (req, res) => {
  allowMethods(req, ['GET'])
  const user = await authUser(req)
  if (!user) throw new HttpError(401, 'Authentication required')
  sendJson(res, 200, { message: 'User authenticated', user })
})
