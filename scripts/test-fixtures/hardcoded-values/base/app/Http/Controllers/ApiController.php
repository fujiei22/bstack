<?php
class ApiController
{
    public function show()
    {
        return response()->json(['ok' => true]);
    }
}
