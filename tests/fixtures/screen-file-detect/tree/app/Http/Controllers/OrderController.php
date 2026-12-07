<?php
class OrderController
{
    protected $class = Order::class;

    public function index()
    {
        return view('admin.orders.index');
    }
}
